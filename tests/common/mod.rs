//! Alat bersama tes: Dawgster yang jalan di port acak, dan sesi yang sudah login.
#![allow(dead_code)] // tiap berkas tes hanya memakai sebagian

use std::{
    net::SocketAddr,
    sync::{Arc, Mutex},
};

use axum::{Json, Router, http::StatusCode, routing::post};
use dawgster::{app::App, config, db::Db, web};
use serde_json::{Value, json};

pub const PASSWORD: &str = "guk-guk-123";

pub async fn serve(router: Router) -> SocketAddr {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    tokio::spawn(async move { axum::serve(listener, router).await.unwrap() });
    address
}

/// Dawgster dengan satu agen `buddy` yang menunjuk provider di `provider`. Mengembalikan alamat dasarnya.
pub async fn start(provider: SocketAddr) -> String {
    let text = format!(
        "[[providers]]\nname = \"tiruan\"\nbase_url = \"http://{provider}/v1\"\n\n\
         [[agents]]\nid = \"buddy\"\nname = \"Buddy\"\nprovider = \"tiruan\"\nmodel = \"m1\"\nsystem = \"Kamu anjing.\"\nmemory = false\n"
    );
    let config = config::parse(&text, |name| (name == "DAWGSTER_PASSWORD").then(|| PASSWORD.to_string())).unwrap();
    let app = App::new(config, Db::open_in_memory().unwrap(), reqwest::Client::new());
    format!("http://{}", serve(web::router(app)).await)
}

pub async fn login(base: &str, password: &str) -> reqwest::Response {
    reqwest::Client::new().post(format!("{base}/api/login")).json(&json!({ "password": password })).send().await.unwrap()
}

/// Bagian `nama=nilai` dari header Set-Cookie sebuah jawaban.
pub fn cookie_of(response: &reqwest::Response) -> String {
    let header = response.headers().get("set-cookie").expect("jawaban tanpa Set-Cookie").to_str().unwrap();
    header.split(';').next().unwrap().to_string()
}

/// Dawgster yang sudah login.
pub struct Site {
    pub base: String,
    pub cookie: String,
}

pub async fn site(provider: SocketAddr) -> Site {
    let base = start(provider).await;
    let cookie = cookie_of(&login(&base, PASSWORD).await);
    Site { base, cookie }
}

impl Site {
    pub async fn get(&self, path: &str) -> reqwest::Response {
        reqwest::Client::new().get(format!("{}{path}", self.base)).header("cookie", &self.cookie).send().await.unwrap()
    }

    pub async fn say(&self, text: &str) -> reqwest::Response {
        self.say_to("buddy", text).await
    }

    pub async fn say_to(&self, agent: &str, text: &str) -> reqwest::Response {
        reqwest::Client::new()
            .post(format!("{}/api/agents/{agent}/chat", self.base))
            .header("cookie", &self.cookie)
            .json(&json!({ "text": text }))
            .send()
            .await
            .unwrap()
    }

    /// Pesan tersimpan untuk `buddy`, sebagai pasangan (peran, isi).
    pub async fn stored(&self) -> Vec<(String, String)> {
        let messages: Vec<Value> = self.get("/api/agents/buddy/messages").await.json().await.unwrap();
        messages.iter().map(|m| (m["role"].as_str().unwrap().into(), m["content"].as_str().unwrap().into())).collect()
    }
}

impl Site {
    pub async fn delete(&self, path: &str) -> reqwest::Response {
        reqwest::Client::new().delete(format!("{}{path}", self.base)).header("cookie", &self.cookie).send().await.unwrap()
    }

    pub async fn post(&self, path: &str, body: Value) -> reqwest::Response {
        reqwest::Client::new().post(format!("{}{path}", self.base)).header("cookie", &self.cookie).json(&body).send().await.unwrap()
    }
}

/// Dawgster dari teks config apa pun, sudah login. Mengembalikan juga keadaan bersamanya, untuk tes
/// yang perlu melihat ke dalam.
pub async fn site_with(text: &str, env: &[(&str, &str)]) -> (Site, Arc<App>) {
    let lookup = |name: &str| {
        let found = env.iter().find(|(key, _)| *key == name).map(|(_, value)| value.to_string());
        found.or_else(|| (name == "DAWGSTER_PASSWORD").then(|| PASSWORD.to_string()))
    };
    let app = App::new(config::parse(text, lookup).unwrap(), Db::open_in_memory().unwrap(), reqwest::Client::new());
    let base = format!("http://{}", serve(web::router(app.clone())).await);
    let cookie = cookie_of(&login(&base, PASSWORD).await);
    (Site { base, cookie }, app)
}

/// Permintaan yang diterima provider tiruan, berurutan.
pub type Seen = Arc<Mutex<Vec<Value>>>;

/// Provider tiruan yang menjawab tiap permintaan dengan aliran berikutnya dari `replies`.
pub async fn scripted_provider(replies: Vec<String>) -> (SocketAddr, Seen) {
    let seen = Seen::default();
    let record = seen.clone();
    let replies = Arc::new(Mutex::new(replies.into_iter()));
    let handler = async move |Json(body): Json<Value>| {
        record.lock().unwrap().push(body);
        match replies.lock().unwrap().next() {
            Some(stream) => (StatusCode::OK, [("content-type", "text/event-stream")], stream),
            None => (StatusCode::INTERNAL_SERVER_ERROR, [("content-type", "text/plain")], "naskah habis".to_string()),
        }
    };
    (serve(Router::new().route("/v1/chat/completions", post(handler))).await, seen)
}

fn stream_of(deltas: &[Value]) -> String {
    let lines = deltas.iter().map(|delta| format!("data: {}\n\n", json!({ "choices": [{ "delta": delta }] })));
    lines.collect::<String>() + "data: [DONE]\n\n"
}

/// Aliran jawaban berupa teks biasa.
pub fn text_stream(text: &str) -> String {
    stream_of(&[json!({ "role": "assistant" }), json!({ "content": text })])
}

/// Aliran jawaban yang meminta satu tool, dengan argumen terpecah dua seperti kiriman provider sungguhan.
pub fn tool_stream(id: &str, name: &str, arguments: &Value) -> String {
    let arguments = arguments.to_string();
    let (first, second) = arguments.split_at(arguments.len() / 2);
    stream_of(&[
        json!({ "tool_calls": [{ "index": 0, "id": id, "type": "function", "function": { "name": name, "arguments": "" } }] }),
        json!({ "tool_calls": [{ "index": 0, "function": { "arguments": first } }] }),
        json!({ "tool_calls": [{ "index": 0, "function": { "arguments": second } }] }),
    ])
}

/// Membaca aliran jawaban sampai peristiwa `name` lengkap. Mengembalikan semua yang datang sebelumnya
/// dan isi peristiwa itu.
pub async fn read_event(response: &mut reqwest::Response, name: &str) -> (String, Value) {
    let marker = format!("event: {name}\ndata: ");
    let mut text = String::new();
    loop {
        if let Some(start) = text.find(&marker) {
            let rest = &text[start + marker.len()..];
            if let Some(end) = rest.find('\n') {
                return (text[..start].to_string(), serde_json::from_str(&rest[..end]).unwrap());
            }
        }
        let chunk = response.chunk().await.unwrap().unwrap_or_else(|| panic!("aliran habis sebelum peristiwa {name}: {text}"));
        text.push_str(&String::from_utf8_lossy(&chunk));
    }
}

/// Server MCP stdio tiruan (butuh python3).
pub const MOCK_MCP: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/mock_mcp.py");

/// Menunggu sampai `ready` benar; untuk pekerjaan yang berjalan di latar, seperti bot dan jadwal.
pub async fn wait_for(what: &str, mut ready: impl FnMut() -> bool) {
    for _ in 0..250 {
        if ready() {
            return;
        }
        tokio::time::sleep(std::time::Duration::from_millis(20)).await;
    }
    panic!("tidak terjadi dalam 5 detik: {what}");
}
