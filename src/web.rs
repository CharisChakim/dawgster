//! Permukaan HTTP: dashboard statis yang ditanam di binary, dan API yang dipakainya.

use std::{
    collections::HashSet,
    convert::Infallible,
    sync::{Arc, Mutex, MutexGuard},
    time::Instant,
};

use axum::{
    Json, Router,
    extract::{Path, Request, State},
    http::{HeaderMap, StatusCode, header},
    middleware::{self, Next},
    response::{
        IntoResponse, Response,
        sse::{Event, KeepAlive, Sse},
    },
    routing::{get, post},
};
use serde::Deserialize;
use serde_json::{Value, json};
use tokio::sync::mpsc;
use tokio_stream::wrappers::UnboundedReceiverStream;

use crate::{
    auth::{self, Auth, LoginError},
    config::Config,
    db::Db,
    llm::{self, ChatMessage},
};

/// Berapa pesan terakhir yang dikirim ke model tiap giliran.
const HISTORY_LIMIT: usize = 40;
/// Berapa pesan terakhir yang ditampilkan dashboard.
const DISPLAY_LIMIT: usize = 200;

pub struct App {
    pub config: Config,
    pub db: Db,
    pub http: reqwest::Client,
    pub auth: Auth,
    busy: Mutex<HashSet<String>>,
}

impl App {
    pub fn new(config: Config, db: Db, http: reqwest::Client) -> Arc<App> {
        Arc::new(App { config, db, http, auth: Auth::default(), busy: Mutex::new(HashSet::new()) })
    }

    fn busy(&self) -> MutexGuard<'_, HashSet<String>> {
        self.busy.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

/// Menandai agen sedang menjawab. Dua giliran bersamaan untuk satu agen akan saling menyelip di
/// riwayatnya, jadi giliran kedua ditolak; tanda dilepas saat nilai ini dibuang, juga bila gilirannya gagal.
struct Turn {
    app: Arc<App>,
    agent_id: String,
}

impl Turn {
    fn begin(app: &Arc<App>, agent_id: &str) -> Option<Turn> {
        app.busy().insert(agent_id.to_string()).then(|| Turn { app: app.clone(), agent_id: agent_id.to_string() })
    }
}

impl Drop for Turn {
    fn drop(&mut self) {
        self.app.busy().remove(&self.agent_id);
    }
}

struct ApiError(StatusCode, String);

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (self.0, Json(json!({ "error": self.1 }))).into_response()
    }
}

fn db_error(error: rusqlite::Error) -> ApiError {
    eprintln!("db: {error}");
    ApiError(StatusCode::INTERNAL_SERVER_ERROR, "database gagal dibaca atau ditulis".into())
}

fn unknown_agent(id: &str) -> ApiError {
    ApiError(StatusCode::NOT_FOUND, format!("agen \"{id}\" tidak ada"))
}

pub fn router(app: Arc<App>) -> Router {
    // Semua yang menyentuh data ada di sini, di belakang penjaga sesi. Rute baru yang memegang data
    // ditambahkan ke `private`, bukan ke router luar.
    let private = Router::new()
        .route("/api/agents", get(agents))
        .route("/api/agents/{id}/messages", get(messages))
        .route("/api/agents/{id}/chat", post(chat))
        .route_layer(middleware::from_fn_with_state(app.clone(), require_session));

    Router::new()
        .route("/", get(async || asset("text/html; charset=utf-8", include_str!("../web/index.html"))))
        .route("/style.css", get(async || asset("text/css; charset=utf-8", include_str!("../web/style.css"))))
        .route("/app.js", get(async || asset("text/javascript; charset=utf-8", include_str!("../web/app.js"))))
        .route("/dogs.js", get(async || asset("text/javascript; charset=utf-8", include_str!("../web/dogs.js"))))
        .route("/health", get(async || Json(json!({ "status": "ok", "version": env!("CARGO_PKG_VERSION") }))))
        .route("/api/login", post(login))
        .route("/api/logout", post(logout))
        .merge(private)
        .with_state(app)
}

/// Menolak permintaan tanpa sesi yang sah sebelum sampai ke handler mana pun di belakangnya.
async fn require_session(State(app): State<Arc<App>>, request: Request, next: Next) -> Response {
    match auth::session_cookie(request.headers()) {
        Some(token) if app.auth.is_valid(token, Instant::now()) => next.run(request).await,
        _ => ApiError(StatusCode::UNAUTHORIZED, "belum login".into()).into_response(),
    }
}

/// Cookie sesi. HttpOnly menjauhkannya dari JavaScript; SameSite=Strict membuat situs lain tidak bisa
/// menumpang sesi ini. Secure dipasang bila proxy di depan melaporkan HTTPS, karena lewat HTTP biasa
/// browser akan membuang cookie Secure dan login tidak pernah berhasil.
fn cookie(headers: &HeaderMap, token: &str, max_age: u64) -> String {
    let https = headers.get("x-forwarded-proto").is_some_and(|proto| proto.as_bytes().eq_ignore_ascii_case(b"https"));
    let secure = if https { "; Secure" } else { "" };
    format!("{}={token}; Path=/; Max-Age={max_age}; HttpOnly; SameSite=Strict{secure}", auth::COOKIE)
}

#[derive(Deserialize)]
struct LoginRequest {
    password: String,
}

async fn login(State(app): State<Arc<App>>, headers: HeaderMap, Json(request): Json<LoginRequest>) -> Response {
    match app.auth.login(&app.config.server.password, &request.password, Instant::now()) {
        Ok(token) => {
            let cookie = cookie(&headers, &token, auth::SESSION_TTL.as_secs());
            (StatusCode::NO_CONTENT, [(header::SET_COOKIE, cookie)]).into_response()
        }
        Err(LoginError::Wrong) => ApiError(StatusCode::UNAUTHORIZED, "kata sandi salah".into()).into_response(),
        Err(LoginError::Locked(left)) => {
            let seconds = left.as_secs().max(1);
            let error = ApiError(
                StatusCode::TOO_MANY_REQUESTS,
                format!("terlalu banyak percobaan, coba lagi dalam {seconds} detik"),
            );
            ([(header::RETRY_AFTER, seconds.to_string())], error).into_response()
        }
    }
}

async fn logout(State(app): State<Arc<App>>, headers: HeaderMap) -> Response {
    if let Some(token) = auth::session_cookie(&headers) {
        app.auth.logout(token);
    }
    (StatusCode::NO_CONTENT, [(header::SET_COOKIE, cookie(&headers, "", 0))]).into_response()
}

fn asset(content_type: &'static str, body: &'static str) -> Response {
    ([(header::CONTENT_TYPE, content_type), (header::CACHE_CONTROL, "no-cache")], body).into_response()
}

async fn agents(State(app): State<Arc<App>>) -> Json<Vec<Value>> {
    let list = app.config.agents.iter();
    Json(list.map(|a| json!({ "id": a.id, "name": a.name, "dog": a.dog, "model": a.model })).collect())
}

async fn messages(State(app): State<Arc<App>>, Path(id): Path<String>) -> Result<Response, ApiError> {
    if !app.config.agents.iter().any(|a| a.id == id) {
        return Err(unknown_agent(&id));
    }
    let history = match app.db.find_conversation(&id).map_err(db_error)? {
        Some(conversation) => app.db.history(conversation, DISPLAY_LIMIT).map_err(db_error)?,
        None => Vec::new(),
    };
    Ok(Json(history).into_response())
}

#[derive(Deserialize)]
struct ChatRequest {
    text: String,
}

fn event(name: &str, data: Value) -> Result<Event, Infallible> {
    Ok(Event::default().event(name).data(data.to_string()))
}

async fn chat(
    State(app): State<Arc<App>>,
    Path(id): Path<String>,
    Json(request): Json<ChatRequest>,
) -> Result<Response, ApiError> {
    let agent_index = app.config.agents.iter().position(|a| a.id == id).ok_or_else(|| unknown_agent(&id))?;
    let agent = &app.config.agents[agent_index];
    // config::parse sudah menjamin provider tiap agen ada.
    let provider_index = app.config.providers.iter().position(|p| p.name == agent.provider).ok_or_else(|| {
        ApiError(StatusCode::INTERNAL_SERVER_ERROR, format!("provider \"{}\" tidak ada", agent.provider))
    })?;

    let text = request.text.trim();
    if text.is_empty() {
        return Err(ApiError(StatusCode::BAD_REQUEST, "pesan kosong".into()));
    }
    let turn = Turn::begin(&app, &id)
        .ok_or_else(|| ApiError(StatusCode::CONFLICT, format!("{} masih menjawab pesan sebelumnya", agent.name)))?;

    let conversation = app.db.conversation_for(&id).map_err(db_error)?;
    app.db.add_message(conversation, "user", text).map_err(db_error)?;
    let history = app.db.history(conversation, HISTORY_LIMIT).map_err(db_error)?;

    let mut prompt = Vec::with_capacity(history.len() + 1);
    if !agent.system.is_empty() {
        prompt.push(ChatMessage { role: "system".into(), content: agent.system.clone() });
    }
    prompt.extend(history.into_iter().map(|m| ChatMessage { role: m.role, content: m.content }));

    let (sender, receiver) = mpsc::unbounded_channel();
    let task_app = app.clone();
    tokio::spawn(async move {
        let _turn = turn;
        let app = task_app;
        let agent = &app.config.agents[agent_index];
        let provider = &app.config.providers[provider_index];
        // Kirim yang gagal berarti browser sudah pergi; jawabannya tetap diselesaikan dan disimpan.
        let answer = llm::stream_chat(&app.http, provider, &agent.model, &prompt, |delta| {
            let _ = sender.send(event("delta", json!({ "text": delta })));
        })
        .await;
        let last = match answer {
            Ok(answer) => match app.db.add_message(conversation, "assistant", &answer) {
                Ok(()) => event("done", json!({})),
                Err(error) => {
                    eprintln!("db: {error}");
                    event("error", json!({ "message": "jawaban tidak tersimpan" }))
                }
            },
            Err(message) => {
                eprintln!("chat {}: {message}", agent.id);
                event("error", json!({ "message": message }))
            }
        };
        let _ = sender.send(last);
    });

    Ok(Sse::new(UnboundedReceiverStream::new(receiver)).keep_alive(KeepAlive::default()).into_response())
}
