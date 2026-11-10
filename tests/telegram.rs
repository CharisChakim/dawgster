//! Gateway Telegram melawan Bot API tiruan: siapa yang dilayani, apa yang dijawab, dan apa yang ditolak.

mod common;

use std::{
    net::SocketAddr,
    sync::{Arc, Mutex},
    time::Duration,
};

use axum::{Json, Router, extract::Path, routing::post};
use common::{MOCK_MCP, scripted_provider, serve, site_with, text_stream, tool_stream, wait_for};
use dawgster::telegram;
use serde_json::{Value, json};

#[derive(Default)]
struct Bot {
    updates: Vec<Value>,
    offsets: Vec<i64>,
    sent: Vec<Value>,
    paths: Vec<String>,
}

/// Bot API tiruan: `getUpdates` pertama menyerahkan `updates`, yang berikutnya menggantung seperti long
/// polling sungguhan saat tidak ada pesan.
async fn bot_api(updates: Vec<Value>) -> (SocketAddr, Arc<Mutex<Bot>>) {
    let state = Arc::new(Mutex::new(Bot { updates, ..Bot::default() }));
    let shared = state.clone();
    let handler = async move |Path((bot, method)): Path<(String, String)>, Json(body): Json<Value>| {
        let result = {
            let mut state = shared.lock().unwrap();
            state.paths.push(bot);
            match method.as_str() {
                "getUpdates" => {
                    state.offsets.push(body["offset"].as_i64().unwrap());
                    let updates = std::mem::take(&mut state.updates);
                    (!updates.is_empty()).then(|| json!(updates))
                }
                "sendMessage" => {
                    state.sent.push(body);
                    Some(json!({}))
                }
                _ => Some(json!(true)),
            }
        };
        let result = match result {
            Some(result) => result,
            None => {
                tokio::time::sleep(Duration::from_secs(3600)).await;
                json!([])
            }
        };
        Json(json!({ "ok": true, "result": result }))
    };
    (serve(Router::new().route("/{bot}/{method}", post(handler))).await, state)
}

fn message(update_id: i64, user: i64, chat: i64, kind: &str, text: &str) -> Value {
    json!({ "update_id": update_id, "message": { "from": { "id": user }, "chat": { "id": chat, "type": kind }, "text": text } })
}

/// Agen `buddy` dengan bot Telegram yang hanya melayani pengguna 111. `extra` menambah isi config.
fn config_with(provider: SocketAddr, api: SocketAddr, agent_extra: &str, extra: &str) -> String {
    format!(
        "[[providers]]\nname = \"tiruan\"\nbase_url = \"http://{provider}/v1\"\n\n{extra}\
         [[agents]]\nid = \"buddy\"\nname = \"Buddy\"\nprovider = \"tiruan\"\nmodel = \"m1\"\nmemory = false\n{agent_extra}\n\
         [[telegram]]\nagent = \"buddy\"\ntoken_env = \"TOKEN\"\nallowed_users = [111]\napi_base = \"http://{api}\"\n"
    )
}

const ENV: &[(&str, &str)] = &[("TOKEN", "123:uji")];

#[tokio::test]
async fn only_the_owner_in_a_private_chat_reaches_the_agent() {
    let (provider, seen) = scripted_provider(vec![text_stream("Guk guk!")]).await;
    let updates = vec![
        message(10, 111, 111, "private", "halo"),
        message(11, 999, 999, "private", "hai bot"),
        message(12, 111, -500, "group", "halo grup"),
    ];
    let (api, bot) = bot_api(updates).await;
    let (site, app) = site_with(&config_with(provider, api, "", ""), ENV).await;
    tokio::spawn(telegram::run(app, 0));

    wait_for("dua jawaban dan polling kedua", || {
        let bot = bot.lock().unwrap();
        bot.sent.len() == 2 && bot.offsets.len() == 2
    })
    .await;
    let bot = bot.lock().unwrap();
    assert_eq!(bot.sent[0], json!({ "chat_id": 111, "text": "Guk guk!" }));
    let refusal = bot.sent[1]["text"].as_str().unwrap();
    assert_eq!(bot.sent[1]["chat_id"], 999);
    assert!(refusal.contains("belum diizinkan") && refusal.contains("999"), "{refusal}");

    let seen = seen.lock().unwrap();
    assert_eq!(seen.len(), 1, "orang asing dan grup tidak boleh sampai ke model");
    assert_eq!(seen[0]["messages"], json!([{ "role": "user", "content": "halo" }]));
    assert_eq!(bot.offsets, [0, 13], "polling berikutnya harus mengonfirmasi semua yang sudah diterima");
    assert!(bot.paths.iter().all(|path| path == "bot123:uji"), "{:?}", bot.paths);
    drop((bot, seen));
    assert!(site.stored().await.is_empty(), "percakapan Telegram terpisah dari percakapan dashboard");
}

#[tokio::test]
async fn a_tool_that_needs_approval_is_refused_without_a_dashboard() {
    let call = tool_stream("c1", "hitung__tambah", &json!({ "a": 2, "b": 3 }));
    let (provider, seen) = scripted_provider(vec![call, text_stream("Butuh izinmu di dashboard.")]).await;
    let (api, bot) = bot_api(vec![message(1, 111, 111, "private", "hitung 2 + 3")]).await;
    let mcp = format!("[[mcp]]\nname = \"hitung\"\ncommand = \"python3\"\nargs = [{MOCK_MCP:?}]\n\n");
    let (_, app) = site_with(&config_with(provider, api, "mcp = [\"hitung\"]", &mcp), ENV).await;
    tokio::spawn(telegram::run(app, 0));

    wait_for("jawaban ke Telegram", || bot.lock().unwrap().sent.len() == 1).await;
    assert_eq!(bot.lock().unwrap().sent[0]["text"], "Butuh izinmu di dashboard.");
    let told = seen.lock().unwrap()[1]["messages"].as_array().unwrap().last().unwrap()["content"].as_str().unwrap().to_string();
    assert!(told.contains("tanpa dashboard"), "{told}");
}

#[tokio::test]
async fn long_answers_are_split_and_failures_are_reported_to_the_chat() {
    let (provider, _) = scripted_provider(vec![text_stream(&"a".repeat(9000))]).await;
    let updates = vec![message(1, 111, 111, "private", "cerita panjang"), message(2, 111, 111, "private", "lagi")];
    let (api, bot) = bot_api(updates).await;
    let (_, app) = site_with(&config_with(provider, api, "", ""), ENV).await;
    tokio::spawn(telegram::run(app, 0));

    wait_for("empat pesan", || bot.lock().unwrap().sent.len() == 4).await;
    let bot = bot.lock().unwrap();
    let lengths: Vec<usize> = bot.sent[..3].iter().map(|sent| sent["text"].as_str().unwrap().len()).collect();
    assert_eq!(lengths, [4000, 4000, 1000]);
    // Naskah provider habis di pesan kedua: pemilik diberi tahu, bukan didiamkan.
    assert!(bot.sent[3]["text"].as_str().unwrap().starts_with("Maaf, ada gangguan"), "{}", bot.sent[3]);
}
