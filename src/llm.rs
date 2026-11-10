//! Klien streaming untuk protokol OpenAI chat completions, termasuk pemanggilan tool. Ditulis langsung
//! di atas HTTP supaya tidak menarik SDK, dan supaya gateway mana pun yang berbicara protokol ini bisa dipakai.

use serde_json::{Value, json};

use crate::config::Provider;

/// Batas jumlah tool yang diminta model dalam satu jawaban; indeks di luar ini diabaikan.
const MAX_TOOL_CALLS: usize = 16;

#[derive(Debug, Default, Clone, PartialEq)]
pub struct ToolCall {
    pub id: String,
    pub name: String,
    /// Argumen sebagai teks JSON, persis seperti yang dikirim model.
    pub arguments: String,
}

#[derive(Debug, Default, PartialEq)]
pub struct Reply {
    pub text: String,
    pub tool_calls: Vec<ToolCall>,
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

/// Menyusun jawaban dari potongan-potongan aliran. Teks datang utuh per potongan; pemanggilan tool
/// datang terpecah (nama dulu, lalu argumen sedikit demi sedikit) dan disatukan per indeksnya.
#[derive(Default)]
struct Accumulator {
    reply: Reply,
}

impl Accumulator {
    /// Potongan teks yang baru datang, bila ada.
    fn feed(&mut self, payload: &str) -> Result<Option<String>, String> {
        let Ok(value) = serde_json::from_str::<Value>(payload) else {
            return Ok(None);
        };
        if let Some(error) = value.get("error") {
            let message = error.get("message").and_then(Value::as_str).map(str::to_string);
            return Err(message.unwrap_or_else(|| error.to_string()));
        }
        let Some(delta) = value.pointer("/choices/0/delta") else {
            return Ok(None);
        };
        for call in delta.get("tool_calls").and_then(Value::as_array).into_iter().flatten() {
            let index = call.get("index").and_then(Value::as_u64).unwrap_or(0) as usize;
            if index >= MAX_TOOL_CALLS {
                continue;
            }
            if self.reply.tool_calls.len() <= index {
                self.reply.tool_calls.resize(index + 1, ToolCall::default());
            }
            let slot = &mut self.reply.tool_calls[index];
            if let Some(id) = call.get("id").and_then(Value::as_str).filter(|id| !id.is_empty()) {
                slot.id = id.to_string();
            }
            if let Some(name) = call.pointer("/function/name").and_then(Value::as_str) {
                slot.name.push_str(name);
            }
            if let Some(arguments) = call.pointer("/function/arguments").and_then(Value::as_str) {
                slot.arguments.push_str(arguments);
            }
        }
        match delta.get("content").and_then(Value::as_str) {
            Some(text) if !text.is_empty() => {
                self.reply.text.push_str(text);
                Ok(Some(text.to_string()))
            }
            _ => Ok(None),
        }
    }

    fn finish(mut self) -> Option<Reply> {
        self.reply.tool_calls.retain(|call| !call.name.is_empty());
        for (index, call) in self.reply.tool_calls.iter_mut().enumerate() {
            // Hasil tool dicocokkan ke panggilannya lewat id, jadi id tidak boleh kosong.
            if call.id.is_empty() {
                call.id = format!("call_{index}");
            }
        }
        (!self.reply.text.is_empty() || !self.reply.tool_calls.is_empty()).then_some(self.reply)
    }
}

/// Mengirim percakapan (dalam bentuk kawat OpenAI) dan memanggil `on_delta` untuk tiap potongan teks.
pub async fn complete(
    http: &reqwest::Client,
    provider: &Provider,
    model: &str,
    messages: &[Value],
    tools: &[Value],
    mut on_delta: impl FnMut(&str),
) -> Result<Reply, String> {
    let mut body = json!({ "model": model, "messages": messages, "stream": true });
    if !tools.is_empty() {
        body["tools"] = json!(tools);
    }
    let mut request = http.post(format!("{}/chat/completions", provider.base_url)).json(&body);
    if let Some(key) = &provider.api_key {
        request = request.bearer_auth(key.expose());
    }

    let name = &provider.name;
    let mut response = request.send().await.map_err(|e| format!("provider \"{name}\" tidak terjangkau: {e}"))?;
    let status = response.status();
    if !status.is_success() {
        let body: String = response.text().await.unwrap_or_default().chars().take(300).collect();
        return Err(format!("provider \"{name}\" menjawab {status}: {body}"));
    }

    let mut sse = SseData::default();
    let mut accumulator = Accumulator::default();
    'stream: while let Some(bytes) = response.chunk().await.map_err(|e| format!("aliran jawaban terputus: {e}"))? {
        for payload in sse.push(&bytes) {
            if payload == "[DONE]" {
                break 'stream;
            }
            if let Some(text) = accumulator.feed(&payload).map_err(|message| format!("provider \"{name}\": {message}"))? {
                on_delta(&text);
            }
        }
    }
    accumulator.finish().ok_or_else(|| format!("provider \"{name}\" tidak mengirim jawaban"))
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
    fn text_and_errors_are_read_from_chunks() {
        let mut accumulator = Accumulator::default();
        assert_eq!(accumulator.feed(r#"{"choices":[{"delta":{"role":"assistant"}}]}"#), Ok(None));
        assert_eq!(accumulator.feed(r#"{"choices":[{"delta":{"content":"hai"}}]}"#), Ok(Some("hai".into())));
        assert_eq!(accumulator.feed("bukan json"), Ok(None));
        assert_eq!(accumulator.feed(r#"{"error":{"message":"kuota habis"}}"#), Err("kuota habis".into()));
        assert_eq!(accumulator.finish().unwrap().text, "hai");
        assert_eq!(Accumulator::default().finish(), None);
    }

    #[test]
    fn tool_calls_are_joined_by_index() {
        let mut accumulator = Accumulator::default();
        for payload in [
            r#"{"choices":[{"delta":{"tool_calls":[{"index":0,"id":"a1","function":{"name":"waktu__sekarang","arguments":""}}]}}]}"#,
            r#"{"choices":[{"delta":{"tool_calls":[{"index":1,"function":{"name":"cuaca","arguments":"{}"}}]}}]}"#,
            r#"{"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"{\"zona\":"}}]}}]}"#,
            r#"{"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"\"WIB\"}"}}]}}]}"#,
            r#"{"choices":[{"delta":{"tool_calls":[{"index":99,"function":{"name":"terlalu_jauh"}}]}}]}"#,
        ] {
            assert_eq!(accumulator.feed(payload), Ok(None));
        }
        let calls = accumulator.finish().unwrap().tool_calls;
        assert_eq!(
            calls,
            [
                ToolCall { id: "a1".into(), name: "waktu__sekarang".into(), arguments: "{\"zona\":\"WIB\"}".into() },
                ToolCall { id: "call_1".into(), name: "cuaca".into(), arguments: "{}".into() },
            ]
        );
    }
}
