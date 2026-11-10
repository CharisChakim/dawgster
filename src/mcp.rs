//! Klien MCP untuk dua jalur: proses anak lewat stdio, dan server jauh lewat HTTP.
//!
//! Proses server stdio adalah bagian paling boros memori dari sebuah mesin agen, jadi ia tidak dihidupkan
//! saat start. Ia dinyalakan saat pertama kali dibutuhkan dan dimatikan setelah menganggur. Daftar tool
//! disimpan di memori, sehingga setelah servernya dimatikan agen masih tahu tool apa yang ada; proses baru
//! dinyalakan lagi hanya ketika sebuah tool benar-benar dipanggil.

use std::{
    collections::HashMap,
    process::Stdio,
    sync::Arc,
    time::{Duration, Instant},
};

use serde_json::{Value, json};
use tokio::{
    io::{AsyncBufReadExt, AsyncWriteExt, BufReader, Lines},
    process::{Child, ChildStdin, ChildStdout, Command},
    sync::Mutex,
    time::timeout,
};

use crate::{config::McpServer, llm::SseData};

const PROTOCOL: &str = "2025-06-18";
const START_TIMEOUT: Duration = Duration::from_secs(30);
const CALL_TIMEOUT: Duration = Duration::from_secs(120);
/// Hasil tool yang lebih panjang dari ini dipotong sebelum sampai ke model.
const MAX_OUTPUT: usize = 20_000;
const MAX_PAGES: usize = 20;
/// Yang diteruskan ke proses server selain nama di `env` config-nya. Lingkungan daemon sendiri berisi
/// kata sandi dashboard dan kunci provider, jadi tidak diwariskan begitu saja.
const PASSED_ENV: [&str; 4] = ["PATH", "HOME", "LANG", "USER"];

#[derive(Debug, Clone, PartialEq)]
pub struct Tool {
    pub name: String,
    pub description: String,
    pub schema: Value,
}

pub struct Mcp(HashMap<String, Entry>);

struct Entry {
    idle: Duration,
    state: Mutex<State>,
}

#[derive(Default)]
struct State {
    conn: Option<Conn>,
    tools: Option<Arc<Vec<Tool>>>,
    last_used: Option<Instant>,
    next_id: u64,
}

enum Conn {
    Stdio(Box<StdioConn>),
    Http { session: Option<String> },
}

struct StdioConn {
    /// Dipegang supaya prosesnya ikut mati saat sambungan ini dibuang (`kill_on_drop`).
    _child: Child,
    stdin: ChildStdin,
    stdout: Lines<BufReader<ChildStdout>>,
}

enum Fail {
    /// Sambungan mati sebelum ada jawaban. Aman dicoba lagi dengan sambungan baru.
    Closed(String),
    /// Server menjawab dengan galat JSON-RPC. Sambungannya masih sehat.
    Rpc(String),
    /// Selain itu, termasuk batas waktu: tool mungkin sudah berjalan, jadi tidak dicoba lagi.
    Other(String),
}

impl Fail {
    fn text(self) -> String {
        match self {
            Fail::Closed(text) | Fail::Rpc(text) | Fail::Other(text) => text,
        }
    }
}

impl Mcp {
    pub fn new(servers: &[McpServer]) -> Mcp {
        let entry = |server: &McpServer| Entry { idle: Duration::from_secs(server.idle_seconds), state: Mutex::default() };
        Mcp(servers.iter().map(|server| (server.name.clone(), entry(server))).collect())
    }

    fn entry(&self, server: &McpServer) -> Result<&Entry, String> {
        self.0.get(&server.name).ok_or_else(|| format!("server MCP \"{}\" tidak terdaftar", server.name))
    }

    /// Daftar tool server ini. Server dihubungi hanya bila daftarnya belum pernah diambil.
    pub async fn tools(&self, http: &reqwest::Client, server: &McpServer) -> Result<Arc<Vec<Tool>>, String> {
        let mut state = self.entry(server)?.state.lock().await;
        if state.tools.is_none() {
            connect(http, server, &mut state).await?;
        }
        Ok(state.tools.clone().unwrap_or_default())
    }

    /// Menjalankan satu tool dan mengembalikan hasilnya sebagai teks untuk model.
    pub async fn call(&self, http: &reqwest::Client, server: &McpServer, tool: &str, arguments: Value) -> Result<String, String> {
        let mut state = self.entry(server)?.state.lock().await;
        let params = json!({ "name": tool, "arguments": arguments });
        let reused = state.conn.is_some();
        let mut result = request(http, server, &mut state, "tools/call", params.clone()).await;
        if reused && matches!(result, Err(Fail::Closed(_))) {
            // Sambungan lama ternyata sudah mati (server crash atau sesi HTTP habis): sekali lagi dengan yang baru.
            result = request(http, server, &mut state, "tools/call", params).await;
        }
        state.last_used = Some(Instant::now());
        result.map(|value| render(&value)).map_err(Fail::text)
    }

    /// Mematikan proses server stdio yang menganggur lebih lama dari `idle_seconds`-nya.
    pub fn reap_idle(&self, now: Instant) {
        for entry in self.0.values() {
            // Kunci yang sedang dipegang berarti servernya sedang dipakai, jadi bukan menganggur.
            let Ok(mut state) = entry.state.try_lock() else { continue };
            let idle = state.last_used.is_some_and(|used| now.saturating_duration_since(used) >= entry.idle);
            if idle && matches!(state.conn, Some(Conn::Stdio(_))) {
                state.conn = None;
            }
        }
    }

    /// Nama server stdio yang prosesnya sedang hidup.
    pub fn running(&self) -> Vec<String> {
        let alive = |entry: &Entry| entry.state.try_lock().map_or(true, |state| matches!(state.conn, Some(Conn::Stdio(_))));
        let mut names: Vec<String> = self.0.iter().filter(|(_, entry)| alive(entry)).map(|(name, _)| name.clone()).collect();
        names.sort();
        names
    }
}

/// Membuka sambungan, berjabat tangan, dan mengambil daftar tool.
async fn connect(http: &reqwest::Client, server: &McpServer, state: &mut State) -> Result<(), String> {
    let name = &server.name;
    let mut conn = match &server.command {
        Some(command) => Conn::Stdio(Box::new(spawn(server, command)?)),
        None => Conn::Http { session: None },
    };
    let next_id = &mut state.next_id;
    let mut id = || {
        *next_id += 1;
        *next_id
    };
    let handshake = async {
        let hello = json!({
            "protocolVersion": PROTOCOL,
            "capabilities": {},
            "clientInfo": { "name": "dawgster", "version": env!("CARGO_PKG_VERSION") },
        });
        rpc(http, server, &mut conn, Some(id()), "initialize", hello).await?;
        rpc(http, server, &mut conn, None, "notifications/initialized", json!({})).await?;

        let mut tools = Vec::new();
        let mut cursor: Option<Value> = None;
        for _ in 0..MAX_PAGES {
            let params = cursor.take().map_or_else(|| json!({}), |cursor| json!({ "cursor": cursor }));
            let page = rpc(http, server, &mut conn, Some(id()), "tools/list", params).await?;
            for tool in page.get("tools").and_then(Value::as_array).into_iter().flatten() {
                let Some(name) = tool.get("name").and_then(Value::as_str) else { continue };
                tools.push(Tool {
                    name: name.to_string(),
                    description: tool.get("description").and_then(Value::as_str).unwrap_or_default().to_string(),
                    schema: tool.get("inputSchema").cloned().unwrap_or_else(|| json!({ "type": "object", "properties": {} })),
                });
            }
            cursor = page.get("nextCursor").filter(|cursor| !cursor.is_null()).cloned();
            if cursor.is_none() {
                break;
            }
        }
        Ok::<_, Fail>(tools)
    };
    let tools = timeout(START_TIMEOUT, handshake)
        .await
        .map_err(|_| format!("server MCP \"{name}\" tidak siap dalam {} detik", START_TIMEOUT.as_secs()))?
        .map_err(Fail::text)?;
    state.tools = Some(Arc::new(tools));
    state.conn = Some(conn);
    state.last_used = Some(Instant::now());
    Ok(())
}

fn spawn(server: &McpServer, program: &str) -> Result<StdioConn, String> {
    let mut command = Command::new(program);
    command.args(&server.args).env_clear().stdin(Stdio::piped()).stdout(Stdio::piped()).kill_on_drop(true);
    for name in PASSED_ENV.iter().copied().chain(server.env.iter().map(String::as_str)) {
        if let Ok(value) = std::env::var(name) {
            command.env(name, value);
        }
    }
    let mut child = command.spawn().map_err(|e| format!("server MCP \"{}\" tidak bisa dijalankan ({program}): {e}", server.name))?;
    let (Some(stdin), Some(stdout)) = (child.stdin.take(), child.stdout.take()) else {
        return Err(format!("server MCP \"{}\" tidak punya stdin/stdout", server.name));
    };
    Ok(StdioConn { _child: child, stdin, stdout: BufReader::new(stdout).lines() })
}

/// Satu permintaan di atas sambungan yang ada (dibuat dulu bila belum ada), dengan batas waktu.
async fn request(http: &reqwest::Client, server: &McpServer, state: &mut State, method: &str, params: Value) -> Result<Value, Fail> {
    if state.conn.is_none() {
        connect(http, server, state).await.map_err(Fail::Other)?;
    }
    state.next_id += 1;
    let id = state.next_id;
    let Some(conn) = state.conn.as_mut() else {
        return Err(Fail::Other(format!("server MCP \"{}\" tidak tersambung", server.name)));
    };
    match timeout(CALL_TIMEOUT, rpc(http, server, conn, Some(id), method, params)).await {
        Ok(Ok(value)) => Ok(value),
        Ok(Err(Fail::Rpc(message))) => Err(Fail::Rpc(message)),
        Ok(Err(fail)) => {
            state.conn = None;
            Err(fail)
        }
        Err(_) => {
            state.conn = None;
            Err(Fail::Other(format!("server MCP \"{}\" tidak menjawab dalam {} detik", server.name, CALL_TIMEOUT.as_secs())))
        }
    }
}

/// Mengirim satu pesan JSON-RPC. Dengan `id`, menunggu dan mengembalikan `result`-nya; tanpa `id` pesan
/// itu notifikasi dan tidak ada yang ditunggu.
async fn rpc(
    http: &reqwest::Client,
    server: &McpServer,
    conn: &mut Conn,
    id: Option<u64>,
    method: &str,
    params: Value,
) -> Result<Value, Fail> {
    let mut message = json!({ "jsonrpc": "2.0", "method": method, "params": params });
    if let Some(id) = id {
        message["id"] = json!(id);
    }
    let answer = match conn {
        Conn::Stdio(io) => io.exchange(&server.name, &message, id).await?,
        Conn::Http { session } => http_exchange(http, server, session, &message, id, method == "initialize").await?,
    };
    let Some(answer) = answer else { return Ok(Value::Null) };
    if let Some(error) = answer.get("error") {
        let text = error.get("message").and_then(Value::as_str).map(str::to_string).unwrap_or_else(|| error.to_string());
        return Err(Fail::Rpc(text));
    }
    Ok(answer.get("result").cloned().unwrap_or(Value::Null))
}

impl StdioConn {
    async fn send(&mut self, name: &str, message: &Value) -> Result<(), Fail> {
        let line = format!("{message}\n");
        let closed = |e: std::io::Error| Fail::Closed(format!("server MCP \"{name}\" menutup sambungan: {e}"));
        self.stdin.write_all(line.as_bytes()).await.map_err(closed)?;
        self.stdin.flush().await.map_err(closed)
    }

    async fn exchange(&mut self, name: &str, message: &Value, expect: Option<u64>) -> Result<Option<Value>, Fail> {
        self.send(name, message).await?;
        let Some(expect) = expect else { return Ok(None) };
        loop {
            let line = self.stdout.next_line().await;
            let line = line.map_err(|e| Fail::Closed(format!("server MCP \"{name}\" tidak terbaca: {e}")))?;
            let line = line.ok_or_else(|| Fail::Closed(format!("server MCP \"{name}\" berhenti sebelum menjawab")))?;
            // Baris yang bukan JSON adalah log yang nyasar ke stdout; dilewati.
            let Ok(value) = serde_json::from_str::<Value>(&line) else { continue };
            if let Some(method) = value.get("method") {
                // Server yang bertanya. Dawgster tidak menawarkan kemampuan klien apa pun, tapi server
                // yang menunggu jawaban akan macet bila didiamkan.
                if let Some(id) = value.get("id") {
                    let reply = if method == "ping" {
                        json!({ "jsonrpc": "2.0", "id": id, "result": {} })
                    } else {
                        json!({ "jsonrpc": "2.0", "id": id, "error": { "code": -32601, "message": "Method not found" } })
                    };
                    self.send(name, &reply).await?;
                }
                continue;
            }
            if value.get("id").and_then(Value::as_u64) == Some(expect) {
                return Ok(Some(value));
            }
        }
    }
}

async fn http_exchange(
    http: &reqwest::Client,
    server: &McpServer,
    session: &mut Option<String>,
    message: &Value,
    expect: Option<u64>,
    first: bool,
) -> Result<Option<Value>, Fail> {
    let name = &server.name;
    let url = server.url.as_deref().unwrap_or_default();
    let mut request = http.post(url).header("accept", "application/json, text/event-stream").json(message);
    if !first {
        request = request.header("mcp-protocol-version", PROTOCOL);
    }
    if let Some(session) = session.as_deref() {
        request = request.header("mcp-session-id", session);
    }
    if let Some(auth) = &server.auth {
        request = request.bearer_auth(auth.expose());
    }
    let unreachable = |e: reqwest::Error| Fail::Closed(format!("server MCP \"{name}\" tidak terjangkau: {}", e.without_url()));
    let mut response = request.send().await.map_err(unreachable)?;

    let status = response.status();
    if status == reqwest::StatusCode::NOT_FOUND && session.is_some() {
        return Err(Fail::Closed(format!("sesi server MCP \"{name}\" sudah berakhir")));
    }
    if !status.is_success() {
        return Err(Fail::Other(format!("server MCP \"{name}\" menjawab {status}")));
    }
    if let Some(id) = response.headers().get("mcp-session-id").and_then(|value| value.to_str().ok()) {
        *session = Some(id.to_string());
    }
    let Some(expect) = expect else { return Ok(None) };

    let is_answer = |value: &Value| value.get("method").is_none() && value.get("id").and_then(Value::as_u64) == Some(expect);
    let content_type = response.headers().get("content-type").and_then(|value| value.to_str().ok()).unwrap_or_default();
    if content_type.starts_with("text/event-stream") {
        let mut sse = SseData::default();
        while let Some(bytes) = response.chunk().await.map_err(unreachable)? {
            let values = sse.push(&bytes).into_iter().filter_map(|payload| serde_json::from_str::<Value>(&payload).ok());
            if let Some(answer) = values.into_iter().find(|value| is_answer(value)) {
                return Ok(Some(answer));
            }
        }
        return Err(Fail::Closed(format!("server MCP \"{name}\" menutup aliran sebelum menjawab")));
    }
    let answer: Value = response.json().await.map_err(|e| Fail::Other(format!("jawaban server MCP \"{name}\" bukan JSON: {}", e.without_url())))?;
    Ok(Some(answer))
}

/// Hasil `tools/call` sebagai teks untuk model.
fn render(result: &Value) -> String {
    let mut text = String::new();
    for item in result.get("content").and_then(Value::as_array).into_iter().flatten() {
        if !text.is_empty() {
            text.push('\n');
        }
        let kind = item.get("type").and_then(Value::as_str).unwrap_or("lain");
        match item.get("text").and_then(Value::as_str) {
            Some(body) if kind == "text" => text.push_str(body),
            _ => text.push_str(&format!("[konten {kind} tidak ditampilkan]")),
        }
    }
    if text.is_empty() {
        if let Some(structured) = result.get("structuredContent") {
            text = structured.to_string();
        }
    }
    if result.get("isError").and_then(Value::as_bool) == Some(true) {
        text = format!("Error: {text}");
    }
    if text.chars().count() > MAX_OUTPUT {
        text = text.chars().take(MAX_OUTPUT).collect::<String>() + "\n[hasil dipotong]";
    }
    text
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn results_become_text_for_the_model() {
        let mixed = json!({ "content": [{ "type": "text", "text": "satu" }, { "type": "image", "data": "..." }, { "type": "text", "text": "dua" }] });
        assert_eq!(render(&mixed), "satu\n[konten image tidak ditampilkan]\ndua");
        assert_eq!(render(&json!({ "content": [{ "type": "text", "text": "rusak" }], "isError": true })), "Error: rusak");
        assert_eq!(render(&json!({ "content": [], "structuredContent": { "n": 1 } })), "{\"n\":1}");

        let long = json!({ "content": [{ "type": "text", "text": "a".repeat(MAX_OUTPUT + 5) }] });
        let cut = render(&long);
        assert!(cut.ends_with("[hasil dipotong]") && cut.chars().count() < MAX_OUTPUT + 30);
    }
}
