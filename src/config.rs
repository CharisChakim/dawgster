//! Konfigurasi dibaca dan diperiksa sekali saat start: config yang salah harus gagal di sini dengan
//! menyebut field-nya, bukan saat pesan pertama datang.

use std::{collections::HashSet, fmt, net::SocketAddr, path::PathBuf};

use serde::Deserialize;

use crate::schedule::{self, Cron};

// Sengaja tanpa Default: satu-satunya jalan membuat Config adalah `parse`, yang menjamin kata sandi terisi.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Config {
    #[serde(default)]
    pub server: Server,
    #[serde(default)]
    pub providers: Vec<Provider>,
    #[serde(default)]
    pub mcp: Vec<McpServer>,
    #[serde(default)]
    pub agents: Vec<Agent>,
    #[serde(default)]
    pub telegram: Vec<Telegram>,
    #[serde(default)]
    pub schedules: Vec<Schedule>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, default)]
pub struct Server {
    pub bind: SocketAddr,
    pub data_dir: PathBuf,
    /// Nama variabel lingkungan yang berisi kata sandi dashboard.
    pub password_env: String,
    #[serde(skip)]
    pub password: Secret,
    /// Selisih waktu setempat dari UTC untuk jadwal, misalnya `+07:00`.
    pub utc_offset: String,
    #[serde(skip)]
    pub offset_seconds: i32,
}

impl Default for Server {
    fn default() -> Self {
        Server {
            bind: SocketAddr::from(([127, 0, 0, 1], 18400)),
            data_dir: PathBuf::from("./data"),
            password_env: "DAWGSTER_PASSWORD".into(),
            password: Secret::default(),
            utc_offset: "+00:00".into(),
            offset_seconds: 0,
        }
    }
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Provider {
    pub name: String,
    pub base_url: String,
    #[serde(default)]
    pub api_key_env: Option<String>,
    #[serde(skip)]
    pub api_key: Option<Secret>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Agent {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub dog: String,
    pub provider: String,
    pub model: String,
    #[serde(default)]
    pub system: String,
    /// Nama server di `[[mcp]]` yang tool-nya boleh dipakai agen ini.
    #[serde(default)]
    pub mcp: Vec<String>,
    /// Ingatan jangka panjang. Dimatikan untuk model yang tidak mendukung tool, karena ingatan memakai tool.
    #[serde(default = "yes")]
    pub memory: bool,
}

fn yes() -> bool {
    true
}

/// Satu server MCP: proses lokal (`command`) atau server jauh (`url`), tepat salah satunya.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct McpServer {
    pub name: String,
    #[serde(default)]
    pub command: Option<String>,
    #[serde(default)]
    pub args: Vec<String>,
    /// Nama variabel lingkungan yang diteruskan ke proses server. Yang tidak disebut tidak diwariskan.
    #[serde(default)]
    pub env: Vec<String>,
    #[serde(default)]
    pub url: Option<String>,
    /// Nama variabel lingkungan berisi token Bearer untuk server `url`.
    #[serde(default)]
    pub auth_env: Option<String>,
    #[serde(skip)]
    pub auth: Option<Secret>,
    #[serde(default)]
    pub approval: Approval,
    /// Proses server dimatikan setelah menganggur selama ini.
    #[serde(default = "default_idle_seconds")]
    pub idle_seconds: u64,
}

fn default_idle_seconds() -> u64 {
    300
}

/// Satu bot Telegram untuk satu agen.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Telegram {
    pub agent: String,
    /// Nama variabel lingkungan berisi token bot dari BotFather.
    pub token_env: String,
    #[serde(skip)]
    pub token: Secret,
    /// ID pengguna Telegram yang dilayani. Wajib diisi: bot Telegram bisa dihubungi siapa saja.
    pub allowed_users: Vec<i64>,
    /// Alamat Bot API. Hanya perlu diubah untuk server Bot API sendiri atau untuk tes.
    #[serde(default = "default_telegram_api")]
    pub api_base: String,
}

fn default_telegram_api() -> String {
    "https://api.telegram.org".into()
}

/// Satu tugas terjadwal: `prompt` dikirim ke `agent` setiap kali `cron` jatuh tempo.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Schedule {
    pub id: String,
    pub agent: String,
    /// `menit jam tanggal bulan hari`, dalam waktu `server.utc_offset`.
    pub cron: String,
    #[serde(skip)]
    pub when: Cron,
    pub prompt: String,
    /// Obrolan Telegram yang menerima hasilnya, lewat bot milik agen itu.
    #[serde(default)]
    pub telegram_chat: Option<i64>,
}

/// Apakah pemilik ditanya dulu sebelum tool server ini dijalankan. Bawaannya ya: tool bisa bertindak
/// di luar percakapan, dan yang memintanya adalah model.
#[derive(Debug, Default, Clone, Copy, PartialEq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Approval {
    #[default]
    Always,
    Never,
}

/// Nilai rahasia yang tidak bisa ikut tercetak lewat `{:?}`, supaya log dan pesan panic tidak membocorkannya.
#[derive(Default)]
pub struct Secret(String);

impl Secret {
    pub fn expose(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for Secret {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("Secret(***)")
    }
}

const MIN_PASSWORD: usize = 8;

/// `env` mencari variabel lingkungan; dipisah supaya tes tidak menyentuh lingkungan proses.
pub fn parse(text: &str, env: impl Fn(&str) -> Option<String>) -> Result<Config, String> {
    let mut config: Config = toml::from_str(text).map_err(|e| e.to_string())?;

    // Tidak ada mode tanpa kata sandi: dashboard memegang percakapan dan, nanti, tool yang bisa bertindak.
    let variable = &config.server.password_env;
    let password = env(variable)
        .ok_or_else(|| format!("kata sandi dashboard belum diisi: isi variabel lingkungan {variable} (server.password_env)"))?;
    if password.chars().count() < MIN_PASSWORD {
        return Err(format!("kata sandi dashboard di {variable} terlalu pendek: minimal {MIN_PASSWORD} karakter"));
    }
    config.server.password = Secret(password);
    config.server.offset_seconds = schedule::parse_offset(&config.server.utc_offset).map_err(|e| format!("server: {e}"))?;

    let mut names = HashSet::new();
    for provider in &mut config.providers {
        let name = &provider.name;
        if name.is_empty() {
            return Err("providers: name tidak boleh kosong".into());
        }
        if !names.insert(name.clone()) {
            return Err(format!("providers: name \"{name}\" dipakai dua kali"));
        }
        if !provider.base_url.starts_with("http://") && !provider.base_url.starts_with("https://") {
            return Err(format!("providers \"{name}\": base_url harus diawali http:// atau https://"));
        }
        provider.base_url = provider.base_url.trim_end_matches('/').to_string();
        if let Some(var) = &provider.api_key_env {
            let value = env(var).filter(|v| !v.is_empty()).ok_or_else(|| {
                format!("providers \"{name}\": api_key_env menunjuk variabel lingkungan {var} yang tidak diisi")
            })?;
            provider.api_key = Some(Secret(value));
        }
    }

    let simple = |text: &str| !text.is_empty() && text.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-');
    let mut servers = HashSet::new();
    for server in &mut config.mcp {
        let name = &server.name;
        // Nama server menjadi awalan nama tool di sisi model, jadi dibatasi ke karakter yang aman di sana.
        if !simple(name) {
            return Err(format!("mcp: name \"{name}\" hanya boleh berisi a-z, 0-9 dan -"));
        }
        if !servers.insert(name.clone()) {
            return Err(format!("mcp: name \"{name}\" dipakai dua kali"));
        }
        match (&server.command, &server.url) {
            (Some(_), None) if server.auth_env.is_some() => {
                return Err(format!("mcp \"{name}\": auth_env hanya berlaku untuk server url"));
            }
            (Some(_), None) => {}
            (None, Some(url)) if !url.starts_with("http://") && !url.starts_with("https://") => {
                return Err(format!("mcp \"{name}\": url harus diawali http:// atau https://"));
            }
            (None, Some(_)) if !server.args.is_empty() || !server.env.is_empty() => {
                return Err(format!("mcp \"{name}\": args dan env hanya berlaku untuk server command"));
            }
            (None, Some(_)) => {}
            _ => return Err(format!("mcp \"{name}\": isi tepat satu dari command atau url")),
        }
        if let Some(var) = &server.auth_env {
            let value = env(var).filter(|v| !v.is_empty()).ok_or_else(|| {
                format!("mcp \"{name}\": auth_env menunjuk variabel lingkungan {var} yang tidak diisi")
            })?;
            server.auth = Some(Secret(value));
        }
    }

    let mut ids = HashSet::new();
    for agent in &config.agents {
        let id = &agent.id;
        // id dipakai di URL, jadi dibatasi ke karakter yang tidak perlu di-escape.
        if id.is_empty() || !id.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-' || c == '_') {
            return Err(format!("agents: id \"{id}\" hanya boleh berisi a-z, 0-9, - dan _"));
        }
        if !ids.insert(id.clone()) {
            return Err(format!("agents: id \"{id}\" dipakai dua kali"));
        }
        if !names.contains(&agent.provider) {
            return Err(format!("agents \"{id}\": provider \"{}\" tidak ada di [[providers]]", agent.provider));
        }
        if agent.model.is_empty() {
            return Err(format!("agents \"{id}\": model tidak boleh kosong"));
        }
        if let Some(missing) = agent.mcp.iter().find(|name| !servers.contains(*name)) {
            return Err(format!("agents \"{id}\": mcp \"{missing}\" tidak ada di [[mcp]]"));
        }
    }

    let mut bots = HashSet::new();
    for bot in &mut config.telegram {
        let agent = &bot.agent;
        if !ids.contains(agent) {
            return Err(format!("telegram: agent \"{agent}\" tidak ada di [[agents]]"));
        }
        if !bots.insert(agent.clone()) {
            return Err(format!("telegram: agent \"{agent}\" punya lebih dari satu bot"));
        }
        if bot.allowed_users.is_empty() {
            return Err(format!("telegram \"{agent}\": allowed_users kosong; isi ID pengguna Telegram yang boleh memakai bot"));
        }
        if !bot.api_base.starts_with("http://") && !bot.api_base.starts_with("https://") {
            return Err(format!("telegram \"{agent}\": api_base harus diawali http:// atau https://"));
        }
        bot.api_base = bot.api_base.trim_end_matches('/').to_string();
        let variable = &bot.token_env;
        let token = env(variable).filter(|v| !v.is_empty()).ok_or_else(|| {
            format!("telegram \"{agent}\": token_env menunjuk variabel lingkungan {variable} yang tidak diisi")
        })?;
        bot.token = Secret(token);
    }

    let mut tasks = HashSet::new();
    for task in &mut config.schedules {
        let id = &task.id;
        if !simple(id) {
            return Err(format!("schedules: id \"{id}\" hanya boleh berisi a-z, 0-9 dan -"));
        }
        if !tasks.insert(id.clone()) {
            return Err(format!("schedules: id \"{id}\" dipakai dua kali"));
        }
        if !ids.contains(&task.agent) {
            return Err(format!("schedules \"{id}\": agent \"{}\" tidak ada di [[agents]]", task.agent));
        }
        if task.prompt.trim().is_empty() {
            return Err(format!("schedules \"{id}\": prompt tidak boleh kosong"));
        }
        if task.telegram_chat.is_some() && !bots.contains(&task.agent) {
            return Err(format!("schedules \"{id}\": telegram_chat butuh [[telegram]] untuk agent \"{}\"", task.agent));
        }
        task.when = Cron::parse(&task.cron).map_err(|e| format!("schedules \"{id}\": {e}"))?;
    }

    Ok(config)
}

#[cfg(test)]
mod tests {
    use super::*;

    const BASE: &str = r#"
        [[providers]]
        name = "p"
        base_url = "http://localhost:1/v1/"
        api_key_env = "KEY"

        [[agents]]
        id = "buddy"
        name = "Buddy"
        provider = "p"
        model = "m"
    "#;

    /// Lingkungan tiruan: kata sandi selalu ada, KEY hanya bila `key` diisi.
    fn env(key: Option<&'static str>) -> impl Fn(&str) -> Option<String> {
        move |name| match name {
            "DAWGSTER_PASSWORD" => Some("guk-guk-123".into()),
            "KEY" => key.map(str::to_string),
            _ => None,
        }
    }

    #[test]
    fn resolves_key_and_trims_base_url() {
        let config = parse(BASE, env(Some("rahasia"))).unwrap();
        assert_eq!(config.providers[0].base_url, "http://localhost:1/v1");
        assert_eq!(config.providers[0].api_key.as_ref().unwrap().expose(), "rahasia");
        assert_eq!(config.server.password.expose(), "guk-guk-123");
        let printed = format!("{config:?}");
        assert!(!printed.contains("rahasia") && !printed.contains("guk-guk"), "{printed}");
    }

    #[test]
    fn missing_key_variable_names_the_variable() {
        let error = parse(BASE, env(None)).unwrap_err();
        assert!(error.contains("KEY"), "{error}");
    }

    #[test]
    fn unknown_provider_and_duplicate_id_fail_at_load() {
        let unknown = BASE.replace("provider = \"p\"", "provider = \"x\"");
        assert!(parse(&unknown, env(Some("k"))).unwrap_err().contains("\"x\""));

        let twice = format!("{BASE}\n[[agents]]\nid = \"buddy\"\nname = \"B\"\nprovider = \"p\"\nmodel = \"m\"\n");
        assert!(parse(&twice, env(Some("k"))).unwrap_err().contains("dua kali"));
    }

    #[test]
    fn unknown_field_is_rejected() {
        assert!(parse("[server]\nbnd = \"127.0.0.1:1\"\n", env(None)).unwrap_err().contains("bnd"));
    }

    #[test]
    fn mcp_servers_are_checked_at_load() {
        let stdio = "[[mcp]]\nname = \"waktu\"\ncommand = \"uvx\"\nargs = [\"mcp-server-time\"]\n";
        let config = parse(stdio, env(None)).unwrap();
        assert_eq!((config.mcp[0].approval, config.mcp[0].idle_seconds), (Approval::Always, 300));

        let http = "[[mcp]]\nname = \"jauh\"\nurl = \"http://x/mcp\"\nauth_env = \"KEY\"\napproval = \"never\"\n";
        let config = parse(http, env(Some("token-rahasia"))).unwrap();
        assert_eq!(config.mcp[0].auth.as_ref().unwrap().expose(), "token-rahasia");
        assert!(parse(http, env(None)).unwrap_err().contains("KEY"));

        for (bad, word) in [
            ("[[mcp]]\nname = \"a\"\n", "tepat satu"),
            ("[[mcp]]\nname = \"a\"\ncommand = \"x\"\nurl = \"http://x\"\n", "tepat satu"),
            ("[[mcp]]\nname = \"a_b\"\ncommand = \"x\"\n", "a-z"),
            ("[[mcp]]\nname = \"a\"\nurl = \"ftp://x\"\n", "http"),
            ("[[mcp]]\nname = \"a\"\ncommand = \"x\"\nauth_env = \"KEY\"\n", "auth_env"),
        ] {
            let error = parse(bad, env(Some("k"))).unwrap_err();
            assert!(error.contains(word), "{bad} -> {error}");
        }

        let unknown = format!("{BASE}mcp = [\"tidak-ada\"]\n");
        assert!(parse(&unknown, env(Some("k"))).unwrap_err().contains("tidak-ada"));
    }

    #[test]
    fn telegram_bots_are_checked_at_load() {
        let bot = |extra: &str| format!("{BASE}\n[[telegram]]\nagent = \"buddy\"\ntoken_env = \"KEY\"\n{extra}");
        let config = parse(&bot("allowed_users = [42]\n"), env(Some("1:token-bot"))).unwrap();
        assert_eq!(config.telegram[0].api_base, "https://api.telegram.org");
        assert_eq!(config.telegram[0].token.expose(), "1:token-bot");
        assert!(!format!("{config:?}").contains("token-bot"));

        let open = parse(&bot("allowed_users = []\n"), env(Some("k"))).unwrap_err();
        assert!(open.contains("allowed_users"), "{open}");
        let twice = bot("allowed_users = [1]\n") + "\n[[telegram]]\nagent = \"buddy\"\ntoken_env = \"KEY\"\nallowed_users = [1]\n";
        assert!(parse(&twice, env(Some("k"))).unwrap_err().contains("lebih dari satu"));
        let stray = bot("allowed_users = [1]\n").replace("agent = \"buddy\"", "agent = \"kucing\"");
        assert!(parse(&stray, env(Some("k"))).unwrap_err().contains("kucing"));
    }

    #[test]
    fn schedules_are_checked_at_load() {
        let task = |extra: &str| format!("[server]\nutc_offset = \"+07:00\"\n{BASE}\n[[schedules]]\nid = \"pagi\"\nagent = \"buddy\"\nprompt = \"Sapa aku.\"\n{extra}");
        let config = parse(&task("cron = \"0 7 * * *\"\n"), env(Some("k"))).unwrap();
        assert_eq!(config.server.offset_seconds, 7 * 3600);
        assert_eq!(config.schedules[0].when, Cron::parse("0 7 * * *").unwrap());

        let bad_cron = parse(&task("cron = \"0 25 * * *\"\n"), env(Some("k"))).unwrap_err();
        assert!(bad_cron.contains("pagi") && bad_cron.contains("jam"), "{bad_cron}");
        let no_bot = parse(&task("cron = \"0 7 * * *\"\ntelegram_chat = 5\n"), env(Some("k"))).unwrap_err();
        assert!(no_bot.contains("telegram_chat"), "{no_bot}");
        let bad_offset = parse("[server]\nutc_offset = \"WIB\"\n", env(None)).unwrap_err();
        assert!(bad_offset.contains("utc_offset"), "{bad_offset}");
    }

    #[test]
    fn the_example_file_is_a_valid_config() {
        let config = parse(include_str!("../dawgster.example.toml"), |_| Some("nilai-contoh".into())).unwrap();
        assert_eq!((config.agents.len(), config.mcp.len(), config.server.offset_seconds), (1, 1, 7 * 3600));
        assert_eq!(config.mcp[0].approval, Approval::Never);
    }

    #[test]
    fn the_dashboard_password_is_required_and_not_short() {
        let missing = parse("", |_| None).unwrap_err();
        assert!(missing.contains("DAWGSTER_PASSWORD"), "{missing}");

        let renamed = parse("[server]\npassword_env = \"SANDI\"\n", |name| (name == "SANDI").then(|| "x9q".into())).unwrap_err();
        assert!(renamed.contains("SANDI") && renamed.contains("minimal 8"), "{renamed}");
        assert!(!renamed.contains("x9q"), "kata sandi tidak boleh ikut tercetak: {renamed}");
    }
}
