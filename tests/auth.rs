//! Login dashboard: apa yang tertutup tanpa sesi, dan bagaimana sesi didapat, dipakai, dan diakhiri.

mod common;

use axum::http::StatusCode;
use common::{PASSWORD, Site, cookie_of, login, start};
use serde_json::json;

/// Tidak ada provider yang didengar di sini; tes ini tidak pernah sampai ke model.
fn nowhere() -> std::net::SocketAddr {
    "127.0.0.1:9".parse().unwrap()
}

#[tokio::test]
async fn data_is_closed_without_a_session_and_the_shell_is_open() {
    let base = start(nowhere()).await;
    let client = reqwest::Client::new();

    for path in ["/api/agents", "/api/agents/buddy/messages"] {
        assert_eq!(client.get(format!("{base}{path}")).send().await.unwrap().status(), StatusCode::UNAUTHORIZED, "{path}");
    }
    let chat = client.post(format!("{base}/api/agents/buddy/chat")).json(&json!({ "text": "halo" })).send().await.unwrap();
    assert_eq!(chat.status(), StatusCode::UNAUTHORIZED);

    let forged = Site { base: base.clone(), cookie: "dawgster_session=tebakan".into() };
    assert_eq!(forged.get("/api/agents").await.status(), StatusCode::UNAUTHORIZED);

    // Halaman login dan pemeriksaan kesehatan harus terjangkau sebelum login.
    for path in ["/", "/app.js", "/style.css", "/dogs.js", "/health"] {
        assert_eq!(client.get(format!("{base}{path}")).send().await.unwrap().status(), StatusCode::OK, "{path}");
    }
}

#[tokio::test]
async fn the_right_password_opens_a_session_and_logout_ends_it() {
    let base = start(nowhere()).await;

    let wrong = login(&base, "bukan-kata-sandi").await;
    assert_eq!(wrong.status(), StatusCode::UNAUTHORIZED);
    assert!(wrong.headers().get("set-cookie").is_none());

    let right = login(&base, PASSWORD).await;
    assert_eq!(right.status(), StatusCode::NO_CONTENT);
    let header = right.headers().get("set-cookie").unwrap().to_str().unwrap().to_string();
    for attribute in ["HttpOnly", "SameSite=Strict", "Path=/", "Max-Age=2592000"] {
        assert!(header.contains(attribute), "{attribute} tidak ada di {header}");
    }
    assert!(!header.contains("Secure"), "lewat HTTP biasa cookie Secure tidak akan tersimpan: {header}");

    let site = Site { base: base.clone(), cookie: cookie_of(&right) };
    assert_eq!(site.get("/api/agents").await.status(), StatusCode::OK);

    let logout = reqwest::Client::new().post(format!("{base}/api/logout")).header("cookie", &site.cookie).send().await.unwrap();
    assert_eq!(logout.status(), StatusCode::NO_CONTENT);
    assert!(logout.headers().get("set-cookie").unwrap().to_str().unwrap().contains("Max-Age=0"));
    assert_eq!(site.get("/api/agents").await.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn the_cookie_is_secure_behind_an_https_proxy() {
    let base = start(nowhere()).await;
    let response = reqwest::Client::new()
        .post(format!("{base}/api/login"))
        .header("x-forwarded-proto", "https")
        .json(&json!({ "password": PASSWORD }))
        .send()
        .await
        .unwrap();
    assert!(response.headers().get("set-cookie").unwrap().to_str().unwrap().contains("; Secure"));
}

#[tokio::test]
async fn wrong_guesses_lock_login_but_not_an_open_session() {
    let base = start(nowhere()).await;
    let site = Site { base: base.clone(), cookie: cookie_of(&login(&base, PASSWORD).await) };

    for _ in 0..5 {
        assert_eq!(login(&base, "tebakan-salah").await.status(), StatusCode::UNAUTHORIZED);
    }
    let locked = login(&base, PASSWORD).await;
    assert_eq!(locked.status(), StatusCode::TOO_MANY_REQUESTS);
    let wait: u64 = locked.headers().get("retry-after").unwrap().to_str().unwrap().parse().unwrap();
    assert!((1..=60).contains(&wait), "{wait}");

    assert_eq!(site.get("/api/agents").await.status(), StatusCode::OK);
}
