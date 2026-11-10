//! Giliran chat dari ujung ke ujung: dashboard → dawgster → provider tiruan → database.

mod common;

use std::sync::{Arc, Mutex};

use axum::{Json, Router, http::StatusCode, routing::post};
use common::{serve, site};
use serde_json::{Value, json};
use tokio::sync::Notify;

const STREAM: &str = concat!(
    "data: {\"choices\":[{\"delta\":{\"role\":\"assistant\"}}]}\n\n",
    "data: {\"choices\":[{\"delta\":{\"content\":\"Guk\"}}]}\n\n",
    "data: {\"choices\":[{\"delta\":{\"content\":\" guk!\"}}]}\n\n",
    "data: [DONE]\n\n",
);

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
    let site = site(provider).await;
    assert!(site.stored().await.is_empty());

    let events = site.say("  halo  ").await.text().await.unwrap();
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
    assert_eq!(site.stored().await, [("user".into(), "halo".into()), ("assistant".into(), "Guk guk!".into())]);

    // Giliran kedua membawa riwayat giliran pertama.
    site.say("lagi").await.text().await.unwrap();
    let second = seen.lock().unwrap()[1].clone();
    let roles: Vec<&str> = second["messages"].as_array().unwrap().iter().map(|m| m["role"].as_str().unwrap()).collect();
    assert_eq!(roles, ["system", "user", "assistant", "user"]);
}

#[tokio::test]
async fn a_provider_failure_is_shown_and_no_answer_is_stored() {
    let provider =
        serve(Router::new().route("/v1/chat/completions", post(async || (StatusCode::INTERNAL_SERVER_ERROR, "meledak")))).await;
    let site = site(provider).await;

    let events = site.say("halo").await.text().await.unwrap();
    assert!(events.contains("event: error"), "{events}");
    assert!(events.contains("meledak"), "{events}");
    assert!(!events.contains("event: done"), "{events}");
    assert_eq!(site.stored().await, [("user".into(), "halo".into())]);

    // Agen tidak boleh tertinggal dalam keadaan sibuk setelah giliran yang gagal.
    assert_eq!(site.say("halo lagi").await.status(), StatusCode::OK);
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
    let site = site(provider).await;

    let first = site.say("satu").await;
    let second = site.say("dua").await;
    assert_eq!(second.status(), StatusCode::CONFLICT);
    assert_eq!(site.stored().await.len(), 1, "pesan yang ditolak tidak boleh tersimpan");

    gate.notify_one();
    assert!(first.text().await.unwrap().contains("event: done"));
    assert_eq!(site.say("tiga").await.status(), StatusCode::OK);
}

#[tokio::test]
async fn unknown_agent_and_empty_message_are_refused() {
    let site = site("127.0.0.1:9".parse().unwrap()).await;
    assert_eq!(site.say_to("kucing", "halo").await.status(), StatusCode::NOT_FOUND);
    assert_eq!(site.say("   ").await.status(), StatusCode::BAD_REQUEST);
    assert_eq!(site.get("/health").await.json::<Value>().await.unwrap()["status"], "ok");
}
