//! Login satu pengguna: kata sandi dari lingkungan, sesi berupa token acak di cookie.
//!
//! Sesi hanya disimpan di memori, jadi restart daemon berarti login ulang. Itu disengaja untuk tahap ini:
//! tidak ada token yang tertulis di disk.

use std::{
    collections::HashMap,
    sync::{Mutex, MutexGuard},
    time::{Duration, Instant},
};

use axum::http::{HeaderMap, header};
use subtle::ConstantTimeEq;

use crate::config::Secret;

pub const COOKIE: &str = "dawgster_session";
pub const SESSION_TTL: Duration = Duration::from_secs(30 * 24 * 60 * 60);
/// Setelah sekian tebakan salah berturut-turut, login dikunci untuk semua orang selama `LOCKOUT`.
/// Kuncinya global, bukan per alamat: di belakang proxy semua permintaan datang dari alamat yang sama,
/// dan hanya ada satu akun yang bisa ditebak. Biayanya: penebak bisa menahan pemilik di luar selama itu.
pub const MAX_FAILURES: u32 = 5;
pub const LOCKOUT: Duration = Duration::from_secs(60);

#[derive(Default)]
pub struct Auth(Mutex<State>);

#[derive(Default)]
struct State {
    sessions: HashMap<String, Instant>,
    failures: u32,
    locked_until: Option<Instant>,
}

#[derive(Debug, PartialEq)]
pub enum LoginError {
    Wrong,
    /// Terkunci; berisi sisa waktunya.
    Locked(Duration),
}

impl Auth {
    fn state(&self) -> MutexGuard<'_, State> {
        self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// Token sesi baru bila `given` cocok. `now` dioper supaya kunci dan kedaluwarsa bisa diuji tanpa menunggu.
    pub fn login(&self, password: &Secret, given: &str, now: Instant) -> Result<String, LoginError> {
        let mut state = self.state();
        if let Some(until) = state.locked_until {
            if now < until {
                // Selama terkunci, kata sandi yang benar pun ditolak: kalau tidak, kunci tidak membatasi tebakan.
                return Err(LoginError::Locked(until - now));
            }
            state.locked_until = None;
        }

        // Waktu banding tidak boleh bergantung pada berapa karakter awal yang cocok.
        let matches: bool = password.expose().as_bytes().ct_eq(given.as_bytes()).into();
        if !matches {
            state.failures += 1;
            if state.failures >= MAX_FAILURES {
                state.failures = 0;
                state.locked_until = Some(now + LOCKOUT);
            }
            return Err(LoginError::Wrong);
        }

        state.failures = 0;
        state.sessions.retain(|_, expires| *expires > now);
        let token = new_token();
        state.sessions.insert(token.clone(), now + SESSION_TTL);
        Ok(token)
    }

    pub fn is_valid(&self, token: &str, now: Instant) -> bool {
        self.state().sessions.get(token).is_some_and(|expires| *expires > now)
    }

    pub fn logout(&self, token: &str) {
        self.state().sessions.remove(token);
    }
}

/// 256 bit dari sumber acak sistem, sebagai heksadesimal.
fn new_token() -> String {
    let mut bytes = [0u8; 32];
    // Tanpa sumber acak yang sehat tidak ada token yang aman dibuat; berhenti lebih baik daripada menebak.
    getrandom::fill(&mut bytes).expect("sumber acak sistem tidak tersedia");
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// Nilai cookie sesi dari header permintaan, bila ada.
pub fn session_cookie(headers: &HeaderMap) -> Option<&str> {
    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(|value| value.split(';'))
        .find_map(|pair| pair.trim().strip_prefix(COOKIE)?.strip_prefix('='))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config;

    fn password() -> Secret {
        let config = config::parse("", |_| Some("guk-guk-123".into())).unwrap();
        config.server.password
    }

    #[test]
    fn a_session_works_until_it_expires_or_is_logged_out() {
        let (auth, password, start) = (Auth::default(), password(), Instant::now());
        let token = auth.login(&password, "guk-guk-123", start).unwrap();
        assert_eq!(token.len(), 64);
        assert_ne!(token, auth.login(&password, "guk-guk-123", start).unwrap());

        assert!(auth.is_valid(&token, start + SESSION_TTL - Duration::from_secs(1)));
        assert!(!auth.is_valid(&token, start + SESSION_TTL));
        assert!(!auth.is_valid("bukan-token", start));

        auth.logout(&token);
        assert!(!auth.is_valid(&token, start));
    }

    #[test]
    fn repeated_wrong_guesses_lock_login_for_a_while() {
        let (auth, password, start) = (Auth::default(), password(), Instant::now());
        for _ in 0..MAX_FAILURES {
            assert_eq!(auth.login(&password, "salah", start), Err(LoginError::Wrong));
        }
        assert_eq!(auth.login(&password, "guk-guk-123", start), Err(LoginError::Locked(LOCKOUT)));
        assert!(auth.login(&password, "guk-guk-123", start + LOCKOUT).is_ok());
    }

    #[test]
    fn a_right_password_resets_the_count() {
        let (auth, password, start) = (Auth::default(), password(), Instant::now());
        for _ in 0..MAX_FAILURES - 1 {
            assert_eq!(auth.login(&password, "salah", start), Err(LoginError::Wrong));
        }
        assert!(auth.login(&password, "guk-guk-123", start).is_ok());
        assert_eq!(auth.login(&password, "salah", start), Err(LoginError::Wrong));
        assert!(auth.login(&password, "guk-guk-123", start).is_ok());
    }

    #[test]
    fn the_session_cookie_is_found_among_others() {
        let mut headers = HeaderMap::new();
        assert_eq!(session_cookie(&headers), None);
        headers.insert(header::COOKIE, "tema=terang; dawgster_session=abc123; x=1".parse().unwrap());
        assert_eq!(session_cookie(&headers), Some("abc123"));
        headers.insert(header::COOKIE, "dawgster_session_lain=zzz".parse().unwrap());
        assert_eq!(session_cookie(&headers), None);
    }
}
