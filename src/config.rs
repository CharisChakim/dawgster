//! Konfigurasi dibaca dan diperiksa sekali saat start: config yang salah harus gagal di sini dengan
//! menyebut field-nya, bukan saat pesan pertama datang.

use std::{collections::HashSet, fmt, net::SocketAddr, path::PathBuf};

use serde::Deserialize;

#[derive(Debug, Default, Deserialize)]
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
}

impl Default for Server {
    fn default() -> Self {
        Server { bind: SocketAddr::from(([127, 0, 0, 1], 18400)), data_dir: PathBuf::from("./data") }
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

/// `env` mencari variabel lingkungan; dipisah supaya tes tidak menyentuh lingkungan proses.
pub fn parse(text: &str, env: impl Fn(&str) -> Option<String>) -> Result<Config, String> {
    let mut config: Config = toml::from_str(text).map_err(|e| e.to_string())?;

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

    #[test]
    fn resolves_key_and_trims_base_url() {
        let config = parse(BASE, |name| (name == "KEY").then(|| "rahasia".to_string())).unwrap();
        assert_eq!(config.providers[0].base_url, "http://localhost:1/v1");
        assert_eq!(config.providers[0].api_key.as_ref().unwrap().expose(), "rahasia");
        assert!(!format!("{config:?}").contains("rahasia"));
    }

    #[test]
    fn missing_key_variable_names_the_variable() {
        let error = parse(BASE, |_| None).unwrap_err();
        assert!(error.contains("KEY"), "{error}");
    }

    #[test]
    fn unknown_provider_and_duplicate_id_fail_at_load() {
        let unknown = BASE.replace("provider = \"p\"", "provider = \"x\"");
        assert!(parse(&unknown, |_| Some("k".into())).unwrap_err().contains("\"x\""));

        let twice = format!("{BASE}\n[[agents]]\nid = \"buddy\"\nname = \"B\"\nprovider = \"p\"\nmodel = \"m\"\n");
        assert!(parse(&twice, |_| Some("k".into())).unwrap_err().contains("dua kali"));
    }

    #[test]
    fn unknown_field_is_rejected() {
        assert!(parse("[server]\nbnd = \"127.0.0.1:1\"\n", |_| None).is_err());
    }
}
