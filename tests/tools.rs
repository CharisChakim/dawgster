//! Tool MCP: agen memakainya, pemilik mengizinkan atau menolak, dan proses server hidup hanya saat perlu.

mod common;

use std::{
    net::SocketAddr,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use axum::{
    Json, Router,
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::post,
};
use common::{read_event, scripted_provider, serve, site_with, text_stream, tool_stream};
use dawgster::{config, mcp::Mcp};
use serde_json::{Value, json};

const FIXTURE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/mock_mcp.py");

/// Satu agen `buddy` dengan server stdio tiruan `hitung`.
fn config_with(provider: SocketAddr, approval: &str) -> String {
    format!(
        "[[providers]]\nname = \"tiruan\"\nbase_url = \"http://{provider}/v1\"\n\n\
         [[mcp]]\nname = \"hitung\"\ncommand = \"python3\"\nargs = [{FIXTURE:?}]\napproval = \"{approval}\"\nidle_seconds = 60\n\n\
         [[agents]]\nid = \"buddy\"\nname = \"Buddy\"\nprovider = \"tiruan\"\nmodel = \"m1\"\nmcp = [\"hitung\"]\n"
    )
}

fn nowhere() -> SocketAddr {
    "127.0.0.1:9".parse().unwrap()
}

fn add() -> String {
    tool_stream("c1", "hitung__tambah", &json!({ "a": 2, "b": 3 }))
}

#[tokio::test]
async fn an_agent_uses_a_tool_and_answers_with_its_result() {
    let (provider, seen) = scripted_provider(vec![add(), text_stream("Hasilnya 5")]).await;
    let (site, _) = site_with(&config_with(provider, "never"), &[]).await;

    let events = site.say("berapa 2 + 3?").await.text().await.unwrap();
    assert!(events.contains("event: tool\ndata: {\"name\":\"hitung__tambah\",\"state\":\"start\"}"), "{events}");
    assert!(events.contains("{\"name\":\"hitung__tambah\",\"state\":\"ok\"}"), "{events}");
    assert!(events.contains("{\"text\":\"Hasilnya 5\"}"), "{events}");
    assert!(events.trim_end().ends_with("event: done\ndata: {}"), "{events}");

    let seen = seen.lock().unwrap().clone();
    let offered: Vec<&str> = seen[0]["tools"].as_array().unwrap().iter().map(|t| t["function"]["name"].as_str().unwrap()).collect();
    assert_eq!(offered, ["hitung__tambah", "hitung__lingkungan", "hitung__gagal"], "kedua halaman daftar tool harus terbaca");
    assert_eq!(seen[0]["tools"][0]["function"]["parameters"]["required"], json!(["a", "b"]));

    let sent = seen[1]["messages"].as_array().unwrap();
    let (call, result) = (&sent[sent.len() - 2], &sent[sent.len() - 1]);
    assert_eq!(call["tool_calls"][0]["function"]["arguments"], "{\"a\":2,\"b\":3}");
    assert_eq!(result, &json!({ "role": "tool", "tool_call_id": "c1", "content": "5" }));

    let roles: Vec<String> = site.stored().await.into_iter().map(|(role, _)| role).collect();
    assert_eq!(roles, ["user", "assistant", "tool", "assistant"]);
}

#[tokio::test]
async fn a_tool_runs_only_after_the_owner_allows_it() {
    let (provider, seen) = scripted_provider(vec![add(), text_stream("Sudah")]).await;
    let (site, _) = site_with(&config_with(provider, "always"), &[]).await;

    let mut response = site.say("hitung").await;
    let (before, request) = read_event(&mut response, "approval").await;
    assert!(!before.contains("\"state\":\"start\""), "tool tidak boleh mulai sebelum diizinkan: {before}");
    assert_eq!((&request["tool"], &request["arguments"]), (&json!("hitung__tambah"), &json!({ "a": 2, "b": 3 })));
    assert_eq!(seen.lock().unwrap().len(), 1, "model belum boleh dipanggil lagi selama menunggu izin");

    let path = format!("/api/approvals/{}", request["id"]);
    assert_eq!(site.post(&path, json!({ "allow": true })).await.status(), StatusCode::NO_CONTENT);
    assert_eq!(site.post(&path, json!({ "allow": true })).await.status(), StatusCode::NOT_FOUND);

    let rest = response.text().await.unwrap();
    assert!(rest.contains("\"state\":\"ok\"") && rest.contains("event: done"), "{rest}");
    let sent = seen.lock().unwrap()[1]["messages"].clone();
    assert_eq!(sent.as_array().unwrap().last().unwrap()["content"], "5");
}

#[tokio::test]
async fn a_refused_tool_does_not_run_and_the_model_is_told() {
    let (provider, seen) = scripted_provider(vec![add(), text_stream("Baik, tidak jadi")]).await;
    let (site, _) = site_with(&config_with(provider, "always"), &[]).await;

    let mut response = site.say("hitung").await;
    let (_, request) = read_event(&mut response, "approval").await;
    let id = request["id"].clone();
    assert_eq!(site.post(&format!("/api/approvals/{id}"), json!({ "allow": false })).await.status(), StatusCode::NO_CONTENT);

    let rest = response.text().await.unwrap();
    assert!(rest.contains("\"state\":\"denied\"") && !rest.contains("\"state\":\"start\""), "{rest}");
    let sent = seen.lock().unwrap()[1]["messages"].clone();
    let told = sent.as_array().unwrap().last().unwrap()["content"].as_str().unwrap().to_string();
    assert!(told.contains("tidak mengizinkan"), "{told}");
}

#[tokio::test]
async fn a_model_that_never_stops_asking_for_tools_is_stopped() {
    let (provider, seen) = scripted_provider(std::iter::repeat_with(add).take(20).collect()).await;
    let (site, _) = site_with(&config_with(provider, "never"), &[]).await;

    let events = site.say("hitung terus").await.text().await.unwrap();
    assert!(events.contains("event: error") && events.contains("langkah"), "{events}");
    assert_eq!(seen.lock().unwrap().len(), dawgster::agent::MAX_STEPS);
}

#[tokio::test]
async fn a_server_gets_only_the_environment_it_was_given_and_its_errors_are_told_apart() {
    let (_, app) = site_with(&config_with(nowhere(), "never"), &[]).await;
    let server = &app.config.mcp[0];

    assert!(std::env::var("CARGO_MANIFEST_DIR").is_ok(), "tes ini butuh variabel yang hanya ada di proses induk");
    let names = app.mcp.call(&app.http, server, "lingkungan", json!({})).await.unwrap();
    assert!(names.contains("PATH") && !names.contains("CARGO"), "{names}");

    // Tool yang gagal: jawabannya untuk model. Tool yang tidak dikenal: galat protokol, sambungan tetap hidup.
    assert_eq!(app.mcp.call(&app.http, server, "gagal", json!({})).await.unwrap(), "Error: sengaja gagal");
    let unknown = app.mcp.call(&app.http, server, "tidak_ada", json!({})).await.unwrap_err();
    assert!(unknown.contains("tidak dikenal"), "{unknown}");
    assert_eq!(app.mcp.running(), ["hitung"]);
}

#[tokio::test]
async fn an_idle_server_is_stopped_and_started_again_when_a_tool_is_called() {
    let (_, app) = site_with(&config_with(nowhere(), "never"), &[]).await;
    let server = &app.config.mcp[0];
    assert!(app.mcp.running().is_empty(), "server tidak boleh hidup sebelum dibutuhkan");

    assert_eq!(app.mcp.tools(&app.http, server).await.unwrap().len(), 3);
    assert_eq!(app.mcp.running(), ["hitung"]);

    app.mcp.reap_idle(Instant::now() + Duration::from_secs(59));
    assert_eq!(app.mcp.running(), ["hitung"]);
    app.mcp.reap_idle(Instant::now() + Duration::from_secs(61));
    assert!(app.mcp.running().is_empty());

    // Daftar tool tetap ada tanpa menyalakan proses; pemanggilan tool yang menyalakannya lagi.
    assert_eq!(app.mcp.tools(&app.http, server).await.unwrap().len(), 3);
    assert!(app.mcp.running().is_empty());
    assert_eq!(app.mcp.call(&app.http, server, "tambah", json!({ "a": 3, "b": 4 })).await.unwrap(), "7");
    assert_eq!(app.mcp.running(), ["hitung"]);
}

/// Server MCP tiruan lewat HTTP: menuntut token dan sesi, dan menjawab tools/call lewat SSE.
#[derive(Default)]
struct Remote {
    issued: u32,
    session: String,
}

async fn remote(state: Arc<Mutex<Remote>>, headers: HeaderMap, body: Value) -> Response {
    if headers.get("authorization").and_then(|value| value.to_str().ok()) != Some("Bearer token-uji") {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    let (method, id) = (body["method"].as_str().unwrap_or_default(), body["id"].clone());
    let mut state = state.lock().unwrap();
    if method == "initialize" {
        state.issued += 1;
        state.session = format!("sesi-{}", state.issued);
        let result = json!({ "jsonrpc": "2.0", "id": id, "result": { "protocolVersion": "2025-06-18", "capabilities": {} } });
        return ([("mcp-session-id", state.session.clone())], Json(result)).into_response();
    }
    if headers.get("mcp-session-id").and_then(|value| value.to_str().ok()) != Some(state.session.as_str()) {
        return StatusCode::NOT_FOUND.into_response();
    }
    match method {
        "notifications/initialized" => StatusCode::ACCEPTED.into_response(),
        "tools/list" => {
            let tool = json!({ "name": "gema", "inputSchema": { "type": "object" } });
            Json(json!({ "jsonrpc": "2.0", "id": id, "result": { "tools": [tool] } })).into_response()
        }
        _ => {
            let text = format!("gema: {}", body["params"]["arguments"]["kata"].as_str().unwrap_or_default());
            let answer = json!({ "jsonrpc": "2.0", "id": id, "result": { "content": [{ "type": "text", "text": text }] } });
            let notice = json!({ "jsonrpc": "2.0", "method": "notifications/progress", "params": {} });
            ([("content-type", "text/event-stream")], format!("event: message\ndata: {notice}\n\nevent: message\ndata: {answer}\n\n")).into_response()
        }
    }
}

#[tokio::test]
async fn a_remote_server_is_used_over_http_and_a_lost_session_is_renewed() {
    let state = Arc::new(Mutex::new(Remote::default()));
    let shared = state.clone();
    let address = serve(Router::new().route("/mcp", post(async move |headers: HeaderMap, Json(body): Json<Value>| remote(shared.clone(), headers, body).await))).await;

    let text = format!("[[mcp]]\nname = \"jauh\"\nurl = \"http://{address}/mcp\"\nauth_env = \"TOKEN\"\n");
    let config = config::parse(&text, |name| Some(if name == "TOKEN" { "token-uji" } else { "guk-guk-123" }.to_string())).unwrap();
    let (mcp, http, server) = (Mcp::new(&config.mcp), reqwest::Client::new(), &config.mcp[0]);

    let tools = mcp.tools(&http, server).await.unwrap();
    assert_eq!((tools.len(), tools[0].name.as_str()), (1, "gema"));
    assert_eq!(mcp.call(&http, server, "gema", json!({ "kata": "halo" })).await.unwrap(), "gema: halo");
    assert!(mcp.running().is_empty(), "server jauh bukan proses kita");

    // Server lupa sesinya (misalnya restart): klien berjabat tangan lagi dan mengulang sekali.
    state.lock().unwrap().session = "hilang".into();
    assert_eq!(mcp.call(&http, server, "gema", json!({ "kata": "lagi" })).await.unwrap(), "gema: lagi");
    assert_eq!(state.lock().unwrap().issued, 2);
}
