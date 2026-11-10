//! Jadwal: jatuh tempo menurut waktu setempat, jalan sekali per menit, dan hasilnya sampai ke Telegram.

mod common;

use std::sync::{Arc, Mutex};

use axum::{Json, Router, extract::Path, routing::post};
use common::{scripted_provider, serve, site_with, text_stream};
use dawgster::schedule;
use serde_json::{Value, json};

/// 10 November 2026 pukul 00.30 UTC, yaitu 07.30 WIB.
const HALF_PAST_SEVEN_WIB: i64 = 1_794_270_600;

#[tokio::test]
async fn a_due_schedule_runs_once_and_reports_to_telegram() {
    let (provider, seen) = scripted_provider(vec![text_stream("Selamat pagi!")]).await;
    let sent: Arc<Mutex<Vec<Value>>> = Arc::default();
    let record = sent.clone();
    let api = serve(Router::new().route(
        "/{bot}/{method}",
        post(async move |Path((_, method)): Path<(String, String)>, Json(body): Json<Value>| {
            if method == "sendMessage" {
                record.lock().unwrap().push(body);
            }
            Json(json!({ "ok": true, "result": {} }))
        }),
    ))
    .await;
    let text = format!(
        "[server]\nutc_offset = \"+07:00\"\n\n[[providers]]\nname = \"tiruan\"\nbase_url = \"http://{provider}/v1\"\n\n\
         [[agents]]\nid = \"buddy\"\nname = \"Buddy\"\nprovider = \"tiruan\"\nmodel = \"m1\"\nmemory = false\n\n\
         [[telegram]]\nagent = \"buddy\"\ntoken_env = \"TOKEN\"\nallowed_users = [111]\napi_base = \"http://{api}\"\n\n\
         [[schedules]]\nid = \"pagi\"\nagent = \"buddy\"\ncron = \"30 7 * * *\"\nprompt = \"Sapa pemilik.\"\ntelegram_chat = 111\n"
    );
    let (site, app) = site_with(&text, &[("TOKEN", "123:uji")]).await;
    let last = async || site.get("/api/schedules").await.json::<Value>().await.unwrap()[0]["last"].clone();
    assert_eq!(last().await, Value::Null);

    // Pukul 07.30 lewat 15 detik: jatuh tempo.
    let due = schedule::tick(&app, HALF_PAST_SEVEN_WIB + 15);
    assert_eq!(due.len(), 1);
    for task in due {
        task.await.unwrap();
    }
    assert_eq!(seen.lock().unwrap()[0]["messages"], json!([{ "role": "user", "content": "Sapa pemilik." }]));
    assert_eq!(*sent.lock().unwrap(), [json!({ "chat_id": 111, "text": "Selamat pagi!" })]);
    assert_eq!(last().await, json!({ "at": HALF_PAST_SEVEN_WIB, "ok": true, "output": "Selamat pagi!" }));

    // Menit yang sama lagi (misalnya daemon restart): tidak dijalankan dua kali. Menit berikutnya: belum waktunya.
    for task in schedule::tick(&app, HALF_PAST_SEVEN_WIB + 40) {
        task.await.unwrap();
    }
    assert_eq!(seen.lock().unwrap().len(), 1);
    assert!(schedule::tick(&app, HALF_PAST_SEVEN_WIB + 60).is_empty());
    assert!(schedule::tick(&app, HALF_PAST_SEVEN_WIB - 7 * 3600).is_empty(), "07.30 UTC bukan 07.30 WIB");

    // Besoknya naskah provider habis: kegagalannya tercatat dan dikabarkan, bukan didiamkan.
    for task in schedule::tick(&app, HALF_PAST_SEVEN_WIB + 86_400) {
        task.await.unwrap();
    }
    let failed = last().await;
    assert_eq!((&failed["at"], &failed["ok"]), (&json!(HALF_PAST_SEVEN_WIB + 86_400), &json!(false)));
    let notice = sent.lock().unwrap()[1]["text"].as_str().unwrap().to_string();
    assert!(notice.starts_with("Jadwal \"pagi\" gagal"), "{notice}");
    assert!(site.stored().await.is_empty(), "percakapan jadwal terpisah dari percakapan dashboard");
}
