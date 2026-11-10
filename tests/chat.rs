//! Giliran chat dari ujung ke ujung: dashboard → dawgster → provider tiruan → database.

use std::{
    net::SocketAddr,
    sync::{Arc, Mutex},
};

use axum::{Json, Router, http::StatusCode, routing::post};
use dawgster::{config, db::Db, web};
use serde_json::{Value, json};
use tokio::sync::Notify;

const STREAM: &str = concat!(
    "data: {\"choices\":[{\"delta\":{\"role\":\"assistant\"}}]}\n\n",
    "data: {\"choices\":[{\"delta\":{\"content\":\"Guk\"}}]}\n\n",
    "data: {\"choices\":[{\"delta\":{\"content\":\" guk!\"}}]}\n\n",
    "data: [DONE]\n\n",
);

async fn serve(router: Router) -> SocketAddr {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    tokio::spawn(async move { axum::serve(listener, router).await.unwrap() });
    address
}

/// dawgster dengan satu agen `buddy` yang menunjuk provider tiruan di `provider`.
async fn dawgster(provider: SocketAddr) -> String {
    let text = format!(
        "[[providers]]\nname = \"tiruan\"\nbase_url = \"http://{provider}/v1\"\n\n\
         [[agents]]\nid = \"buddy\"\nname = \"Buddy\"\nprovider = \"tiruan\"\nmodel = \"m1\"\nsystem = \"Kamu anjing.\"\n"
    );
    let config = config::parse(&text, |_| None).unwrap();
    let app = web::App::new(config, Db::open_in_memory().unwrap(), reqwest::Client::new());
    format!("http://{}", serve(web::router(app)).await)
}

async fn say(base: &str, text: &str) -> reqwest::Response {
    reqwest::Client::new().post(format!("{base}/api/agents/buddy/chat")).json(&json!({ "text": text })).send().await.unwrap()
}

async fn stored(base: &str) -> Vec<(String, String)> {
    let messages: Vec<Value> = reqwest::get(format!("{base}/api/agents/buddy/messages")).await.unwrap().json().await.unwrap();
    messages.iter().map(|m| (m["role"].as_str().unwrap().into(), m["content"].as_str().unwrap().into())).collect()
}

#[tokio::test]
async fn a_turn_streams_the_answer_and_keeps_both_sides() {
    let seen: Arc<Mutex<Vec<Value>>> = Arc::default();
    let record = seen.clone();
    let provider = serve(Router::new().route(
        "/v1/chat/completions",
        post(async move |Json(body): Json<Value>| {
            record.lock().unwrap().push(body);
            ([("content-type", "text/event-stream")], STREAM)
        }),
    ))
    .await;
    let base = dawgster(provider).await;
    assert!(stored(&base).await.is_empty());

    let events = say(&base, "  halo  ").await.text().await.unwrap();
    assert!(events.contains("event: delta\ndata: {\"text\":\"Guk\"}"), "{events}");
    assert!(events.contains("{\"text\":\" guk!\"}"), "{events}");
    assert!(events.trim_end().ends_with("event: done\ndata: {}"), "{events}");

    let first = seen.lock().unwrap()[0].clone();
    assert_eq!(first["model"], "m1");
    assert_eq!(first["stream"], true);
    assert_eq!(
        first["messages"],
        json!([{ "role": "system", "content": "Kamu anjing." }, { "role": "user", "content": "halo" }])
    );
    assert_eq!(stored(&base).await, [("user".into(), "halo".into()), ("assistant".into(), "Guk guk!".into())]);

    // Giliran kedua membawa riwayat giliran pertama.
    say(&base, "lagi").await.text().await.unwrap();
    let second = seen.lock().unwrap()[1].clone();
    let roles: Vec<&str> = second["messages"].as_array().unwrap().iter().map(|m| m["role"].as_str().unwrap()).collect();
    assert_eq!(roles, ["system", "user", "assistant", "user"]);
}

#[tokio::test]
async fn a_provider_failure_is_shown_and_no_answer_is_stored() {
    let provider =
        serve(Router::new().route("/v1/chat/completions", post(async || (StatusCode::INTERNAL_SERVER_ERROR, "meledak")))).await;
    let base = dawgster(provider).await;

    let events = say(&base, "halo").await.text().await.unwrap();
    assert!(events.contains("event: error"), "{events}");
    assert!(events.contains("meledak"), "{events}");
    assert!(!events.contains("event: done"), "{events}");
    assert_eq!(stored(&base).await, [("user".into(), "halo".into())]);

    // Agen tidak boleh tertinggal dalam keadaan sibuk setelah giliran yang gagal.
    assert_eq!(say(&base, "halo lagi").await.status(), StatusCode::OK);
}

#[tokio::test]
async fn a_second_turn_waits_for_the_first() {
    let gate = Arc::new(Notify::new());
    let wait = gate.clone();
    let provider = serve(Router::new().route(
        "/v1/chat/completions",
        post(async move || {
            wait.notified().await;
            ([("content-type", "text/event-stream")], STREAM)
        }),
    ))
    .await;
    let base = dawgster(provider).await;

    let first = say(&base, "satu").await;
    let second = say(&base, "dua").await;
    assert_eq!(second.status(), StatusCode::CONFLICT);
    assert_eq!(stored(&base).await.len(), 1, "pesan yang ditolak tidak boleh tersimpan");

    gate.notify_one();
    assert!(first.text().await.unwrap().contains("event: done"));
    assert_eq!(say(&base, "tiga").await.status(), StatusCode::OK);
}

#[tokio::test]
async fn unknown_agent_and_empty_message_are_refused() {
    let base = dawgster("127.0.0.1:9".parse().unwrap()).await;
    let client = reqwest::Client::new();
    let missing = client.post(format!("{base}/api/agents/kucing/chat")).json(&json!({ "text": "halo" })).send().await.unwrap();
    assert_eq!(missing.status(), StatusCode::NOT_FOUND);
    assert_eq!(say(&base, "   ").await.status(), StatusCode::BAD_REQUEST);
    assert_eq!(reqwest::get(format!("{base}/health")).await.unwrap().json::<Value>().await.unwrap()["status"], "ok");
}
