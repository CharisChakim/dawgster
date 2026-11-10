//! Permukaan HTTP: dashboard statis yang ditanam di binary, dan API yang dipakainya.

use std::{convert::Infallible, sync::Arc, time::Instant};

use axum::{
    Json, Router,
    extract::{Path, Request, State},
    http::{HeaderMap, StatusCode, header},
    middleware::{self, Next},
    response::{
        IntoResponse, Response,
        sse::{Event, KeepAlive, Sse},
    },
    routing::{delete, get, post},
};
use serde::Deserialize;
use serde_json::{Value, json};
use tokio::sync::mpsc;
use tokio_stream::wrappers::UnboundedReceiverStream;

use crate::{
    agent::{self, Source, TurnEvent},
    app::App,
    auth::{self, LoginError},
};

/// Berapa pesan terakhir yang ditampilkan dashboard.
const DISPLAY_LIMIT: usize = 200;
/// Berapa ingatan terbaru yang ditampilkan dashboard.
const MEMORY_LIMIT: usize = 200;
/// Kanal percakapan yang dibuka dari dashboard.
const CHANNEL: &str = "dashboard";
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

fn agent_index(app: &App, id: &str) -> Result<usize, ApiError> {
    app.config.agents.iter().position(|agent| agent.id == id).ok_or_else(|| unknown_agent(id))
}

pub fn router(app: Arc<App>) -> Router {
    // Semua yang menyentuh data ada di sini, di belakang penjaga sesi. Rute baru yang memegang data
    // ditambahkan ke `private`, bukan ke router luar.
    let private = Router::new()
        .route("/api/agents", get(agents))
        .route("/api/agents/{id}/messages", get(messages))
        .route("/api/agents/{id}/chat", post(chat))
        .route("/api/approvals/{id}", post(approve))
        .route("/api/agents/{id}/memories", get(memories))
        .route("/api/agents/{id}/memories/{memory}", delete(forget))
        .route("/api/schedules", get(schedules))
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
    agent_index(&app, &id)?;
    let history = match app.db.find_conversation(&id, CHANNEL).map_err(db_error)? {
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
    let index = agent_index(&app, &id)?;
    let text = request.text.trim().to_string();
    if text.is_empty() {
        return Err(ApiError(StatusCode::BAD_REQUEST, "pesan kosong".into()));
    }
    // Kunci diambil sebelum apa pun disimpan, supaya pesan yang ditolak tidak masuk riwayat.
    let turn = app.turns[index].clone().try_lock_owned().map_err(|_| {
        ApiError(StatusCode::CONFLICT, format!("{} masih menjawab pesan sebelumnya", app.config.agents[index].name))
    })?;
    let conversation = app.db.conversation_for(&id, CHANNEL).map_err(db_error)?;

    let (sender, receiver) = mpsc::unbounded_channel();
    let task_app = app.clone();
    tokio::spawn(async move {
        let _turn = turn;
        let app = task_app;
        // Kirim yang gagal berarti browser sudah pergi; gilirannya tetap diselesaikan dan disimpan.
        let events = sender.clone();
        let forward = move |turn_event: TurnEvent| {
            let _ = events.send(match turn_event {
                TurnEvent::Delta(text) => event("delta", json!({ "text": text })),
                TurnEvent::Tool { name, state } => event("tool", json!({ "name": name, "state": state })),
                TurnEvent::Approval { id, tool, arguments } => {
                    event("approval", json!({ "id": id, "tool": tool, "arguments": arguments }))
                }
            });
        };
        let last = match agent::run_turn(&app, index, conversation, &text, Source::Dashboard, forward).await {
            Ok(_) => event("done", json!({})),
            Err(message) => {
                eprintln!("chat {}: {message}", app.config.agents[index].id);
                event("error", json!({ "message": message }))
            }
        };
        let _ = sender.send(last);
    });

    Ok(Sse::new(UnboundedReceiverStream::new(receiver)).keep_alive(KeepAlive::default()).into_response())
}

#[derive(Deserialize)]
struct ApprovalRequest {
    allow: bool,
}

/// Jawaban pemilik atas permintaan izin menjalankan tool.
async fn approve(State(app): State<Arc<App>>, Path(id): Path<u64>, Json(request): Json<ApprovalRequest>) -> Result<StatusCode, ApiError> {
    if app.approvals.answer(id, request.allow) {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError(StatusCode::NOT_FOUND, "permintaan izin itu sudah tidak menunggu".into()))
    }
}

async fn memories(State(app): State<Arc<App>>, Path(id): Path<String>) -> Result<Response, ApiError> {
    agent_index(&app, &id)?;
    Ok(Json(app.db.list_memories(&id, MEMORY_LIMIT).map_err(db_error)?).into_response())
}

async fn forget(State(app): State<Arc<App>>, Path((id, memory)): Path<(String, i64)>) -> Result<StatusCode, ApiError> {
    agent_index(&app, &id)?;
    if app.db.delete_memory(&id, memory).map_err(db_error)? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError(StatusCode::NOT_FOUND, "ingatan itu tidak ada".into()))
    }
}

/// Jadwal dari config, masing-masing dengan hasil jalan terakhirnya.
async fn schedules(State(app): State<Arc<App>>) -> Result<Json<Vec<Value>>, ApiError> {
    let mut list = Vec::new();
    for schedule in &app.config.schedules {
        let last = app.db.last_run(&schedule.id).map_err(db_error)?;
        let last = last.map(|run| json!({ "at": run.minute * 60, "ok": run.ok, "output": run.output }));
        list.push(json!({ "id": schedule.id, "agent": schedule.agent, "cron": schedule.cron, "prompt": schedule.prompt, "last": last }));
    }
    Ok(Json(list))
}
