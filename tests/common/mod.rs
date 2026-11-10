//! Alat bersama tes: Dawgster yang jalan di port acak, dan sesi yang sudah login.
#![allow(dead_code)] // tiap berkas tes hanya memakai sebagian

use std::net::SocketAddr;

use axum::Router;
use dawgster::{config, db::Db, web};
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
         [[agents]]\nid = \"buddy\"\nname = \"Buddy\"\nprovider = \"tiruan\"\nmodel = \"m1\"\nsystem = \"Kamu anjing.\"\n"
    );
    let config = config::parse(&text, |name| (name == "DAWGSTER_PASSWORD").then(|| PASSWORD.to_string())).unwrap();
    let app = web::App::new(config, Db::open_in_memory().unwrap(), reqwest::Client::new());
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
