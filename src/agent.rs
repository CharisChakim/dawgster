//! Satu giliran agen, sama untuk dashboard, Telegram, dan jadwal: pesan masuk, model menjawab atau
//! meminta tool, tool dijalankan, dan itu berulang sampai ada jawaban akhir.

use std::{collections::HashMap, sync::Arc, time::Duration};

use serde_json::{Value, json};

use crate::{
    app::App,
    config::{Agent, Approval},
    db::Message,
    llm::{self, ToolCall},
};

/// Berapa pesan terakhir yang dikirim ke model tiap langkah.
const HISTORY_LIMIT: usize = 40;
/// Berapa kali model boleh meminta tool dalam satu giliran sebelum giliran itu dihentikan.
pub const MAX_STEPS: usize = 8;
const APPROVAL_WAIT: Duration = Duration::from_secs(300);
/// Berapa ingatan yang disisipkan ke prompt tiap giliran, dan berapa yang dikembalikan `memory_search`.
const RECALL_LIMIT: usize = 5;
const SEARCH_LIMIT: usize = 10;
/// Ingatan yang lebih panjang dari ini dipotong saat disimpan.
const MAX_MEMORY: usize = 2000;
const MAX_TERMS: usize = 12;

const MEMORY_NOTE: &str = "Kamu punya ingatan jangka panjang yang bertahan di semua percakapan. Simpan hal yang layak \
diingat tentang pengguna (nama, kesukaan, keputusan, hal yang diminta untuk diingat) dengan tool memory_save, satu fakta \
per panggilan. Pakai memory_search bila butuh sesuatu yang tidak ada di percakapan ini.";

/// Dari mana giliran datang. Menentukan apakah ada orang yang bisa ditanya sebelum tool dijalankan.
#[derive(Clone, Copy, PartialEq)]
pub enum Source {
    Dashboard,
    /// Telegram dan jadwal: tidak ada dashboard yang terbuka untuk menjawab permintaan izin.
    Background,
}

pub enum TurnEvent {
    Delta(String),
    /// `state`: "start", "ok", "error", atau "denied".
    Tool { name: String, state: &'static str },
    Approval { id: u64, tool: String, arguments: Value },
}

enum Route {
    Mcp { server: usize, tool: String },
    MemorySave,
    MemorySearch,
}

#[derive(Default)]
struct Tools {
    definitions: Vec<Value>,
    routes: HashMap<String, Route>,
}

/// Nama tool di sisi model: nama server dan nama tool digabung, supaya dua server boleh punya tool
/// bernama sama. Protokol OpenAI hanya menerima huruf, angka, `_` dan `-`, paling panjang 64.
fn public_name(server: &str, tool: &str) -> Option<String> {
    let name = format!("{server}__{tool}");
    let valid = name.len() <= 64 && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-');
    valid.then_some(name)
}

async fn tools_for(app: &App, agent_index: usize) -> Tools {
    let mut tools = Tools::default();
    for name in &app.config.agents[agent_index].mcp {
        let Some(server) = app.config.mcp.iter().position(|server| &server.name == name) else { continue };
        let listed = match app.mcp.tools(&app.http, &app.config.mcp[server]).await {
            Ok(listed) => listed,
            Err(message) => {
                // Satu server yang mati tidak boleh membuat agen bisu; ia jalan tanpa tool server itu.
                eprintln!("mcp {name}: {message}");
                continue;
            }
        };
        for tool in listed.iter() {
            let Some(public) = public_name(name, &tool.name) else {
                eprintln!("mcp {name}: tool \"{}\" dilewati, namanya tidak bisa dipakai model", tool.name);
                continue;
            };
            tools.definitions.push(json!({
                "type": "function",
                "function": { "name": public, "description": tool.description, "parameters": tool.schema },
            }));
            tools.routes.insert(public, Route::Mcp { server, tool: tool.name.clone() });
        }
    }
    if app.config.agents[agent_index].memory {
        let text = |name: &str, about: &str| json!({ "type": "object", "properties": { name: { "type": "string", "description": about } }, "required": [name] });
        tools.definitions.push(json!({ "type": "function", "function": {
            "name": "memory_save",
            "description": "Menyimpan satu fakta ke ingatan jangka panjang.",
            "parameters": text("text", "Fakta yang disimpan, sebagai satu kalimat yang berdiri sendiri."),
        } }));
        tools.definitions.push(json!({ "type": "function", "function": {
            "name": "memory_search",
            "description": "Mencari di ingatan jangka panjang berdasarkan kata.",
            "parameters": text("query", "Kata-kata yang dicari."),
        } }));
        tools.routes.insert("memory_save".into(), Route::MemorySave);
        tools.routes.insert("memory_search".into(), Route::MemorySearch);
    }
    tools
}

/// Kata-kata pencarian dari sebuah teks: huruf kecil, minimal tiga karakter, tanpa ulangan.
pub(crate) fn search_terms(text: &str) -> Vec<String> {
    let mut terms: Vec<String> = Vec::new();
    for word in text.split(|c: char| !c.is_alphanumeric()) {
        let word = word.to_lowercase();
        if word.chars().count() >= 3 && !terms.contains(&word) {
            terms.push(word);
        }
        if terms.len() == MAX_TERMS {
            break;
        }
    }
    terms
}

/// Prompt sistem untuk satu giliran: milik agen, lalu catatan ingatan dan ingatan yang berkaitan dengan
/// pesan yang baru masuk. Ingatan dicari sekali per giliran, bukan per langkah tool.
fn system_prompt(app: &App, agent: &Agent, text: &str) -> String {
    let mut prompt = agent.system.clone();
    if !agent.memory {
        return prompt;
    }
    if !prompt.is_empty() {
        prompt.push_str("\n\n");
    }
    prompt.push_str(MEMORY_NOTE);
    let recalled = app.db.search_memories(&agent.id, &search_terms(text), RECALL_LIMIT).unwrap_or_else(|error| {
        eprintln!("db: {error}");
        Vec::new()
    });
    if !recalled.is_empty() {
        prompt.push_str("\n\nIngatan yang mungkin berkaitan dengan pesan terakhir:");
        for memory in recalled {
            prompt.push_str("\n- ");
            prompt.push_str(&memory.content);
        }
    }
    prompt
}

/// Riwayat tersimpan dalam bentuk kawat OpenAI.
///
/// Provider menolak percakapan yang pemanggilan tool-nya tidak lengkap, dan satu penolakan itu akan
/// terulang di setiap giliran berikutnya. Jadi di sini dibuang: awalan sebelum pesan user pertama (jendela
/// riwayat bisa memotong di tengah pemanggilan), pemanggilan yang hasilnya tidak semua tersimpan (giliran
/// yang terhenti di tengah jalan), dan hasil tool yang kehilangan pemanggilnya.
pub(crate) fn wire(history: &[Message]) -> Vec<Value> {
    let start = history.iter().position(|message| message.role == "user").unwrap_or(history.len());
    let history = &history[start..];
    let call_id = |message: &Message| message.meta.as_ref().and_then(|meta| meta.get("tool_call_id")).cloned();

    let mut out = Vec::with_capacity(history.len());
    let mut index = 0;
    while index < history.len() {
        let message = &history[index];
        let calls = message.meta.as_ref().and_then(|meta| meta.get("tool_calls")).and_then(Value::as_array);
        match (message.role.as_str(), calls) {
            ("assistant", Some(calls)) => {
                let mut end = index + 1;
                while end < history.len() && history[end].role == "tool" {
                    end += 1;
                }
                let results = &history[index + 1..end];
                let complete = calls.iter().all(|call| results.iter().any(|result| call_id(result).as_ref() == call.get("id")));
                if complete {
                    let content = if message.content.is_empty() { Value::Null } else { json!(message.content) };
                    out.push(json!({ "role": "assistant", "content": content, "tool_calls": calls }));
                    for result in results {
                        out.push(json!({ "role": "tool", "tool_call_id": call_id(result), "content": result.content }));
                    }
                }
                index = end;
            }
            ("tool", _) => index += 1,
            _ => {
                out.push(json!({ "role": message.role, "content": message.content }));
                index += 1;
            }
        }
    }
    out
}

/// Menjalankan satu giliran sampai jawaban akhir. Pemanggil sudah memegang kunci giliran agen ini.
pub async fn run_turn(
    app: &Arc<App>,
    agent_index: usize,
    conversation: i64,
    text: &str,
    source: Source,
    mut emit: impl FnMut(TurnEvent) + Send,
) -> Result<String, String> {
    let agent = &app.config.agents[agent_index];
    let provider = app.config.providers.iter().find(|provider| provider.name == agent.provider);
    let provider = provider.ok_or_else(|| format!("provider \"{}\" tidak ada", agent.provider))?;
    let db = |error: rusqlite::Error| {
        eprintln!("db: {error}");
        "database gagal dibaca atau ditulis".to_string()
    };

    app.db.add_message(conversation, "user", text, None).map_err(db)?;
    let tools = tools_for(app, agent_index).await;
    let system = system_prompt(app, agent, text);

    for _ in 0..MAX_STEPS {
        let mut prompt = Vec::new();
        if !system.is_empty() {
            prompt.push(json!({ "role": "system", "content": system }));
        }
        prompt.extend(wire(&app.db.history(conversation, HISTORY_LIMIT).map_err(db)?));

        let on_delta = |delta: &str| emit(TurnEvent::Delta(delta.to_string()));
        let reply = llm::complete(&app.http, provider, &agent.model, &prompt, &tools.definitions, on_delta).await?;
        if reply.tool_calls.is_empty() {
            app.db.add_message(conversation, "assistant", &reply.text, None).map_err(db)?;
            return Ok(reply.text);
        }

        let calls: Vec<Value> = reply
            .tool_calls
            .iter()
            .map(|call| json!({ "id": call.id, "type": "function", "function": { "name": call.name, "arguments": call.arguments } }))
            .collect();
        app.db.add_message(conversation, "assistant", &reply.text, Some(&json!({ "tool_calls": calls }))).map_err(db)?;
        for call in &reply.tool_calls {
            let output = run_tool(app, &tools, &agent.id, call, source, &mut emit).await;
            let meta = json!({ "tool_call_id": call.id, "name": call.name });
            app.db.add_message(conversation, "tool", &output, Some(&meta)).map_err(db)?;
        }
    }
    Err(format!("{} berhenti setelah {MAX_STEPS} langkah tool tanpa jawaban akhir", agent.name))
}

/// Menjalankan satu tool dan mengembalikan teks untuk model. Kegagalan juga dikembalikan sebagai teks,
/// supaya model bisa menjelaskannya atau mencoba cara lain.
async fn run_tool(
    app: &Arc<App>,
    tools: &Tools,
    agent_id: &str,
    call: &ToolCall,
    source: Source,
    emit: &mut (impl FnMut(TurnEvent) + Send),
) -> String {
    let name = call.name.clone();
    let mut state = |state: &'static str| emit(TurnEvent::Tool { name: name.clone(), state });

    let Some(route) = tools.routes.get(&call.name) else {
        state("error");
        return format!("Error: tool \"{}\" tidak ada", call.name);
    };
    let arguments = if call.arguments.trim().is_empty() { Ok(json!({})) } else { serde_json::from_str::<Value>(&call.arguments) };
    let Ok(arguments) = arguments else {
        state("error");
        return "Error: argumen tool bukan JSON yang sah".into();
    };

    match route {
        Route::Mcp { server, tool } => {
            let server = &app.config.mcp[*server];
            if server.approval == Approval::Always {
                let allowed = match source {
                    Source::Background => None,
                    Source::Dashboard => {
                        let (id, answer) = app.approvals.open();
                        emit(TurnEvent::Approval { id, tool: call.name.clone(), arguments: arguments.clone() });
                        let allowed = matches!(tokio::time::timeout(APPROVAL_WAIT, answer).await, Ok(Ok(true)));
                        app.approvals.close(id);
                        Some(allowed)
                    }
                };
                let refusal = match allowed {
                    Some(true) => None,
                    Some(false) => Some("Error: pemilik tidak mengizinkan tool ini dijalankan."),
                    None => Some("Error: tool ini butuh izin pemilik lewat dashboard, dan giliran ini berjalan tanpa dashboard."),
                };
                if let Some(refusal) = refusal {
                    emit(TurnEvent::Tool { name: call.name.clone(), state: "denied" });
                    return refusal.into();
                }
            }
            emit(TurnEvent::Tool { name: call.name.clone(), state: "start" });
            match app.mcp.call(&app.http, server, tool, arguments).await {
                Ok(output) => {
                    emit(TurnEvent::Tool { name: call.name.clone(), state: "ok" });
                    output
                }
                Err(message) => {
                    emit(TurnEvent::Tool { name: call.name.clone(), state: "error" });
                    format!("Error: {message}")
                }
            }
        }
        // Tool ingatan hanya menyentuh database sendiri, jadi tidak meminta izin.
        Route::MemorySave | Route::MemorySearch => {
            let field = if matches!(route, Route::MemorySave) { "text" } else { "query" };
            let value = arguments.get(field).and_then(Value::as_str).map(str::trim).unwrap_or_default();
            let result = if value.is_empty() {
                Err(format!("Error: {field} kosong"))
            } else if matches!(route, Route::MemorySave) {
                let fact: String = value.chars().take(MAX_MEMORY).collect();
                app.db.add_memory(agent_id, &fact).map(|_| "Tersimpan.".to_string()).map_err(|error| {
                    eprintln!("db: {error}");
                    "Error: ingatan gagal disimpan".to_string()
                })
            } else {
                match app.db.search_memories(agent_id, &search_terms(value), SEARCH_LIMIT) {
                    Ok(found) if found.is_empty() => Ok("Tidak ada ingatan yang cocok.".to_string()),
                    Ok(found) => Ok(found.iter().map(|memory| format!("- {}", memory.content)).collect::<Vec<_>>().join("\n")),
                    Err(error) => {
                        eprintln!("db: {error}");
                        Err("Error: ingatan gagal dicari".to_string())
                    }
                }
            };
            emit(TurnEvent::Tool { name: call.name.clone(), state: if result.is_ok() { "ok" } else { "error" } });
            result.unwrap_or_else(|error| error)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn message(role: &str, content: &str, meta: Option<Value>) -> Message {
        Message { role: role.into(), content: content.into(), meta, created_at: 0 }
    }

    fn call(id: &str) -> Value {
        json!({ "tool_calls": [{ "id": id, "type": "function", "function": { "name": "t", "arguments": "{}" } }] })
    }

    #[test]
    fn complete_tool_exchanges_are_kept_in_wire_form() {
        let history = [
            message("user", "jam berapa?", None),
            message("assistant", "", Some(call("a1"))),
            message("tool", "07.00", Some(json!({ "tool_call_id": "a1", "name": "t" }))),
            message("assistant", "Jam tujuh.", None),
        ];
        let wire = wire(&history);
        assert_eq!(wire.len(), 4);
        assert_eq!(wire[1]["content"], Value::Null);
        assert_eq!(wire[1]["tool_calls"][0]["id"], "a1");
        assert_eq!(wire[2], json!({ "role": "tool", "tool_call_id": "a1", "content": "07.00" }));
    }

    #[test]
    fn broken_tool_exchanges_are_dropped() {
        // Jendela riwayat memotong di tengah: hasil tool dan jawaban tanpa pesan user di depannya.
        let cut = [message("tool", "x", Some(json!({ "tool_call_id": "lama" }))), message("assistant", "sisa", None), message("user", "halo", None)];
        assert_eq!(wire(&cut), [json!({ "role": "user", "content": "halo" })]);

        // Giliran terhenti setelah pemanggilan tersimpan tapi sebelum hasilnya.
        let dangling = [message("user", "satu", None), message("assistant", "", Some(call("a1"))), message("user", "dua", None)];
        let roles: Vec<String> = wire(&dangling).iter().map(|m| m["role"].as_str().unwrap().to_string()).collect();
        assert_eq!(roles, ["user", "user"]);
    }

    #[test]
    fn search_terms_are_plain_words() {
        assert_eq!(search_terms("Aku suka KOPI, kopi hitam! di 2026"), ["aku", "suka", "kopi", "hitam", "2026"]);
        assert!(search_terms("a b \" * ()").is_empty());
        assert_eq!(search_terms(&"satu dua tiga empat lima enam tujuh delapan sembilan sepuluh sebelas duabelas tigabelas".repeat(2)).len(), MAX_TERMS);
    }

    #[test]
    fn tool_names_must_fit_the_protocol() {
        assert_eq!(public_name("waktu", "sekarang").as_deref(), Some("waktu__sekarang"));
        assert_eq!(public_name("waktu", "ada spasi"), None);
        assert_eq!(public_name("waktu", &"x".repeat(70)), None);
    }
}
