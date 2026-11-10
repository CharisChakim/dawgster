use std::{
    path::PathBuf,
    process::ExitCode,
    time::{Duration, Instant},
};

use dawgster::{
    config::{self, Config},
    app::App,
    db::Db,
    schedule, telegram, web,
};

const USAGE: &str = "dawgster [--config <file>] | --version";

// Satu thread: pekerjaannya menunggu jaringan, bukan menghitung. Thread tambahan hanya menambah memori.
#[tokio::main(flavor = "current_thread")]
async fn main() -> ExitCode {
    match run().await {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            eprintln!("dawgster: {message}");
            ExitCode::FAILURE
        }
    }
}

async fn run() -> Result<(), String> {
    let mut config_path: Option<PathBuf> = None;
    let mut args = std::env::args().skip(1);
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--config" => config_path = Some(args.next().ok_or("--config butuh nama file")?.into()),
            "--version" => {
                println!("{}", env!("CARGO_PKG_VERSION"));
                return Ok(());
            }
            _ => return Err(format!("argumen \"{arg}\" tidak dikenal. Pemakaian: {USAGE}")),
        }
    }

    let config = load_config(config_path)?;
    std::fs::create_dir_all(&config.server.data_dir)
        .map_err(|e| format!("data_dir {} tidak bisa dibuat: {e}", config.server.data_dir.display()))?;
    let db_path = config.server.data_dir.join("dawgster.db");
    let db = Db::open(&db_path).map_err(|e| format!("database {} tidak bisa dibuka: {e}", db_path.display()))?;
    let http = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(10))
        .read_timeout(Duration::from_secs(120))
        .build()
        .map_err(|e| format!("klien HTTP tidak bisa dibuat: {e}"))?;

    let bind = config.server.bind;
    let agent_count = config.agents.len();
    let listener = tokio::net::TcpListener::bind(bind).await.map_err(|e| format!("{bind} tidak bisa dipakai: {e}"))?;
    eprintln!("dawgster {} di http://{bind}, {agent_count} agen", env!("CARGO_PKG_VERSION"));

    let app = App::new(config, db, http);
    let reaper = app.clone();
    tokio::spawn(async move {
        // Proses server MCP yang menganggur dimatikan di sini; lihat src/mcp.rs.
        let mut tick = tokio::time::interval(Duration::from_secs(30));
        loop {
            tick.tick().await;
            reaper.mcp.reap_idle(Instant::now());
        }
    });

    for bot in 0..app.config.telegram.len() {
        tokio::spawn(telegram::run(app.clone(), bot));
    }

    if !app.config.schedules.is_empty() {
        tokio::spawn(schedule::run(app.clone()));
    }

    axum::serve(listener, web::router(app))
        .with_graceful_shutdown(shutdown())
        .await
        .map_err(|e| format!("server berhenti: {e}"))
}

/// File yang disebut lewat --config wajib ada. Tanpa --config, `dawgster.toml` dipakai bila ada, dan
/// tanpanya daemon tetap jalan dengan bawaan supaya dashboard bisa dibuka sebelum ada agen.
fn load_config(path: Option<PathBuf>) -> Result<Config, String> {
    let explicit = path.is_some();
    let path = path.unwrap_or_else(|| PathBuf::from("dawgster.toml"));
    let text = match std::fs::read_to_string(&path) {
        Ok(text) => text,
        Err(error) if !explicit && error.kind() == std::io::ErrorKind::NotFound => {
            eprintln!("dawgster: {} tidak ada, memakai bawaan tanpa agen", path.display());
            String::new()
        }
        Err(error) => return Err(format!("{} tidak bisa dibaca: {error}", path.display())),
    };
    config::parse(&text, |name| std::env::var(name).ok()).map_err(|e| format!("{}: {e}", path.display()))
}

async fn shutdown() {
    let interrupt = tokio::signal::ctrl_c();
    #[cfg(unix)]
    {
        use tokio::signal::unix::{SignalKind, signal};
        match signal(SignalKind::terminate()) {
            Ok(mut terminate) => {
                tokio::select! {
                    _ = interrupt => {}
                    _ = terminate.recv() => {}
                }
            }
            Err(_) => {
                let _ = interrupt.await;
            }
        }
    }
    #[cfg(not(unix))]
    {
        let _ = interrupt.await;
    }
}
