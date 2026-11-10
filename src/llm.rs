//! Klien streaming untuk protokol OpenAI chat completions. Ditulis langsung di atas HTTP supaya tidak
//! menarik SDK, dan supaya gateway mana pun yang berbicara protokol ini bisa dipakai.

use serde::Serialize;
use serde_json::{Value, json};

use crate::config::Provider;

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
}

/// Memotong aliran byte SSE menjadi isi baris `data:`. Potongan jaringan bisa membelah baris, bahkan
/// membelah satu karakter UTF-8, jadi byte ditahan sampai barisnya utuh sebelum diubah ke teks.
#[derive(Default)]
pub struct SseData {
    buffer: Vec<u8>,
}

impl SseData {
    pub fn push(&mut self, chunk: &[u8]) -> Vec<String> {
        self.buffer.extend_from_slice(chunk);
        let mut payloads = Vec::new();
        while let Some(end) = self.buffer.iter().position(|&byte| byte == b'\n') {
            let line: Vec<u8> = self.buffer.drain(..=end).collect();
            let line = String::from_utf8_lossy(&line);
            if let Some(payload) = line.trim_end_matches(['\n', '\r']).strip_prefix("data:") {
                payloads.push(payload.trim_start().to_string());
            }
        }
        payloads
    }
}

enum Chunk {
    Text(String),
    Error(String),
    Other,
}

fn read_chunk(payload: &str) -> Chunk {
    let Ok(value) = serde_json::from_str::<Value>(payload) else {
        return Chunk::Other;
    };
    if let Some(error) = value.get("error") {
        let message = error.get("message").and_then(Value::as_str).map(str::to_string);
        return Chunk::Error(message.unwrap_or_else(|| error.to_string()));
    }
    match value.pointer("/choices/0/delta/content").and_then(Value::as_str) {
        Some(text) if !text.is_empty() => Chunk::Text(text.to_string()),
        _ => Chunk::Other,
    }
}

/// Mengirim percakapan dan memanggil `on_delta` untuk tiap potongan teks. Mengembalikan jawaban utuh.
pub async fn stream_chat(
    http: &reqwest::Client,
    provider: &Provider,
    model: &str,
    messages: &[ChatMessage],
    mut on_delta: impl FnMut(&str),
) -> Result<String, String> {
    let mut request = http
        .post(format!("{}/chat/completions", provider.base_url))
        .json(&json!({ "model": model, "messages": messages, "stream": true }));
    if let Some(key) = &provider.api_key {
        request = request.bearer_auth(key.expose());
    }

    let mut response = request.send().await.map_err(|e| format!("provider \"{}\" tidak terjangkau: {e}", provider.name))?;
    let status = response.status();
    if !status.is_success() {
        let body: String = response.text().await.unwrap_or_default().chars().take(300).collect();
        return Err(format!("provider \"{}\" menjawab {status}: {body}", provider.name));
    }

    let mut sse = SseData::default();
    let mut answer = String::new();
    'stream: while let Some(bytes) = response.chunk().await.map_err(|e| format!("aliran jawaban terputus: {e}"))? {
        for payload in sse.push(&bytes) {
            if payload == "[DONE]" {
                break 'stream;
            }
            match read_chunk(&payload) {
                Chunk::Text(text) => {
                    on_delta(&text);
                    answer.push_str(&text);
                }
                Chunk::Error(message) => return Err(format!("provider \"{}\": {message}", provider.name)),
                Chunk::Other => {}
            }
        }
    }

    if answer.is_empty() {
        return Err(format!("provider \"{}\" tidak mengirim teks jawaban", provider.name));
    }
    Ok(answer)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lines_split_across_chunks_are_joined() {
        let mut sse = SseData::default();
        assert!(sse.push(b"data: {\"a\"").is_empty());
        assert_eq!(sse.push(b":1}\r\n\r\n: ping\ndata:[DONE]\n"), ["{\"a\":1}", "[DONE]"]);
    }

    #[test]
    fn a_character_split_across_chunks_survives() {
        let bytes = "data: anjing 🐶\n".as_bytes();
        let cut = bytes.len() - 3; // di tengah emoji empat byte
        let mut sse = SseData::default();
        assert!(sse.push(&bytes[..cut]).is_empty());
        assert_eq!(sse.push(&bytes[cut..]), ["anjing 🐶"]);
    }

    #[test]
    fn chunk_kinds() {
        assert!(matches!(read_chunk(r#"{"choices":[{"delta":{"content":"hai"}}]}"#), Chunk::Text(t) if t == "hai"));
        assert!(matches!(read_chunk(r#"{"choices":[{"delta":{"role":"assistant"}}]}"#), Chunk::Other));
        assert!(matches!(read_chunk(r#"{"error":{"message":"kuota habis"}}"#), Chunk::Error(m) if m == "kuota habis"));
        assert!(matches!(read_chunk("bukan json"), Chunk::Other));
    }
}
