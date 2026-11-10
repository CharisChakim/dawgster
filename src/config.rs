//! Konfigurasi dibaca dan diperiksa sekali saat start: config yang salah harus gagal di sini dengan
//! menyebut field-nya, bukan saat pesan pertama datang.

use std::{collections::HashSet, fmt, net::SocketAddr, path::PathBuf};

use serde::Deserialize;

// Sengaja tanpa Default: satu-satunya jalan membuat Config adalah `parse`, yang menjamin kata sandi terisi.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Config {
    #[serde(default)]
    pub server: Server,
    #[serde(default)]
    pub providers: Vec<Provider>,
    #[serde(default)]
    pub agents: Vec<Agent>,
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
}

impl Default for Server {
    fn default() -> Self {
        Server {
            bind: SocketAddr::from(([127, 0, 0, 1], 18400)),
            data_dir: PathBuf::from("./data"),
            password_env: "DAWGSTER_PASSWORD".into(),
            password: Secret::default(),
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
    fn the_dashboard_password_is_required_and_not_short() {
        let missing = parse("", |_| None).unwrap_err();
        assert!(missing.contains("DAWGSTER_PASSWORD"), "{missing}");

        let renamed = parse("[server]\npassword_env = \"SANDI\"\n", |name| (name == "SANDI").then(|| "x9q".into())).unwrap_err();
        assert!(renamed.contains("SANDI") && renamed.contains("minimal 8"), "{renamed}");
        assert!(!renamed.contains("x9q"), "kata sandi tidak boleh ikut tercetak: {renamed}");
    }
}
