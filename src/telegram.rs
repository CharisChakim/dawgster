//! Gateway Telegram: satu bot per agen, lewat long polling di atas klien HTTP yang sama. Tanpa SDK.
//!
//! Hanya obrolan pribadi dengan pengguna yang terdaftar di `allowed_users` yang dilayani. Token bot ada
//! di dalam URL API Telegram, jadi setiap galat HTTP dibersihkan dari URL-nya sebelum dicetak.

use std::{sync::Arc, time::Duration};

use serde_json::{Value, json};

use crate::{
    agent::{self, Source},
    app::App,
};

/// Berapa lama Telegram menahan `getUpdates` saat tidak ada pesan. Harus di bawah batas baca klien HTTP.
const POLL_SECONDS: u64 = 50;
const RETRY_DELAY: Duration = Duration::from_secs(5);
/// Batas Telegram 4096 karakter per pesan; jawaban yang lebih panjang dikirim berpotong-potong.
const MAX_MESSAGE: usize = 4000;

/// Melayani satu bot selamanya.
pub async fn run(app: Arc<App>, bot: usize) {
    let mut offset = 0;
    loop {
        if let Err(message) = poll(&app, bot, &mut offset).await {
            eprintln!("telegram {}: {message}", app.config.telegram[bot].agent);
            tokio::time::sleep(RETRY_DELAY).await;
        }
    }
}

async fn poll(app: &Arc<App>, bot: usize, offset: &mut i64) -> Result<(), String> {
    let request = json!({ "offset": *offset, "timeout": POLL_SECONDS, "allowed_updates": ["message"] });
    let updates = call(app, bot, "getUpdates", request).await?;
    for update in updates.as_array().into_iter().flatten() {
        // Maju dulu, baru dilayani: pesan yang membuat giliran gagal tidak boleh datang lagi tanpa henti.
        if let Some(id) = update.get("update_id").and_then(Value::as_i64) {
            *offset = (*offset).max(id + 1);
        }
        if let Some(message) = update.get("message") {
            handle(app, bot, message).await;
        }
    }
    Ok(())
}

async fn handle(app: &Arc<App>, bot: usize, message: &Value) {
    let config = &app.config.telegram[bot];
    let Some(chat) = message.pointer("/chat/id").and_then(Value::as_i64) else { return };
    if message.pointer("/chat/type").and_then(Value::as_str) != Some("private") {
        return;
    }
    let user = message.pointer("/from/id").and_then(Value::as_i64);
    if !user.is_some_and(|user| config.allowed_users.contains(&user)) {
        // ID-nya disebut supaya pemilik tahu angka mana yang harus ditaruh di allowed_users.
        let id = user.map_or_else(|| "tidak diketahui".to_string(), |user| user.to_string());
        send_text(app, bot, chat, &format!("Kamu belum diizinkan memakai bot ini. ID Telegram kamu: {id}")).await;
        return;
    }
    let Some(text) = message.get("text").and_then(Value::as_str).map(str::trim).filter(|text| !text.is_empty()) else {
        send_text(app, bot, chat, "Aku baru bisa membaca pesan teks.").await;
        return;
    };
    let Some(agent) = app.config.agents.iter().position(|agent| agent.id == config.agent) else { return };

    // Menunggu bila agen sedang menjawab di tempat lain; pesan Telegram tidak ditolak.
    let _turn = app.turns[agent].clone().lock_owned().await;
    let _ = call(app, bot, "sendChatAction", json!({ "chat_id": chat, "action": "typing" })).await;
    let reply = match app.db.conversation_for(&config.agent, &format!("telegram:{chat}")) {
        Ok(conversation) => agent::run_turn(app, agent, conversation, text, Source::Background, |_| {}).await,
        Err(error) => {
            eprintln!("db: {error}");
            Err("database gagal dibaca atau ditulis".into())
        }
    };
    let reply = reply.unwrap_or_else(|message| {
        eprintln!("telegram {}: {message}", config.agent);
        format!("Maaf, ada gangguan: {message}")
    });
    send_text(app, bot, chat, &reply).await;
}

/// Mengirim teks ke satu obrolan, dipotong bila melebihi batas Telegram. Kegagalan dicatat, tidak dilempar.
pub async fn send_text(app: &Arc<App>, bot: usize, chat: i64, text: &str) {
    let characters: Vec<char> = text.chars().collect();
    for part in characters.chunks(MAX_MESSAGE) {
        let part: String = part.iter().collect();
        if let Err(message) = call(app, bot, "sendMessage", json!({ "chat_id": chat, "text": part })).await {
            eprintln!("telegram {}: {message}", app.config.telegram[bot].agent);
            return;
        }
    }
}

async fn call(app: &Arc<App>, bot: usize, method: &str, body: Value) -> Result<Value, String> {
    let config = &app.config.telegram[bot];
    let url = format!("{}/bot{}/{method}", config.api_base, config.token.expose());
    let response = app.http.post(url).json(&body).send().await.map_err(|e| format!("{method} gagal: {}", e.without_url()))?;
    let answer: Value = response.json().await.map_err(|e| format!("{method}: jawaban bukan JSON: {}", e.without_url()))?;
    if answer.get("ok").and_then(Value::as_bool) == Some(true) {
        Ok(answer.get("result").cloned().unwrap_or(Value::Null))
    } else {
        let description = answer.get("description").and_then(Value::as_str).unwrap_or("tanpa keterangan");
        Err(format!("{method} ditolak Telegram: {description}"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{config, db::Db};

    #[tokio::test]
    async fn a_network_failure_does_not_print_the_bot_token() {
        let text = "[[providers]]\nname = \"p\"\nbase_url = \"http://127.0.0.1:9\"\n\n\
                    [[agents]]\nid = \"buddy\"\nname = \"Buddy\"\nprovider = \"p\"\nmodel = \"m\"\n\n\
                    [[telegram]]\nagent = \"buddy\"\ntoken_env = \"TOKEN\"\nallowed_users = [1]\napi_base = \"http://127.0.0.1:9\"\n";
        let env = |name: &str| Some(if name == "TOKEN" { "123:token-sangat-rahasia" } else { "guk-guk-123" }.to_string());
        let app = App::new(config::parse(text, env).unwrap(), Db::open_in_memory().unwrap(), reqwest::Client::new());

        let error = call(&app, 0, "getUpdates", json!({})).await.unwrap_err();
        assert!(error.contains("getUpdates") && !error.contains("rahasia"), "{error}");
    }
}
