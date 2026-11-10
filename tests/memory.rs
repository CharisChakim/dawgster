//! Ingatan jangka panjang: disimpan lewat tool, kembali di giliran lain, milik satu agen, dan bisa dihapus.

mod common;

use axum::http::StatusCode;
use common::{scripted_provider, site, site_with, text_stream, tool_stream};
use serde_json::{Value, json};

fn config_with(provider: std::net::SocketAddr) -> String {
    format!(
        "[[providers]]\nname = \"tiruan\"\nbase_url = \"http://{provider}/v1\"\n\n\
         [[agents]]\nid = \"buddy\"\nname = \"Buddy\"\nprovider = \"tiruan\"\nmodel = \"m1\"\nsystem = \"Kamu anjing.\"\n\n\
         [[agents]]\nid = \"moka\"\nname = \"Moka\"\nprovider = \"tiruan\"\nmodel = \"m1\"\n"
    )
}

/// Isi prompt sistem dari permintaan ke-`index` yang diterima provider.
fn system_of(seen: &common::Seen, index: usize) -> String {
    let seen = seen.lock().unwrap();
    assert_eq!(seen[index]["messages"][0]["role"], "system");
    seen[index]["messages"][0]["content"].as_str().unwrap().to_string()
}

#[tokio::test]
async fn a_saved_fact_comes_back_in_later_turns_until_it_is_deleted() {
    let save = tool_stream("m1", "memory_save", &json!({ "text": "Pemilik suka kopi hitam" }));
    let replies = vec![save, text_stream("Kuingat."), text_stream("Kopi hitam."), text_stream("Entah."), text_stream("Lupa.")];
    let (provider, seen) = scripted_provider(replies).await;
    let (site, _) = site_with(&config_with(provider), &[]).await;

    let events = site.say("ingat ya, aku suka kopi hitam").await.text().await.unwrap();
    assert!(events.contains("{\"name\":\"memory_save\",\"state\":\"ok\"}"), "{events}");
    let first = system_of(&seen, 0);
    assert!(first.starts_with("Kamu anjing.\n\n") && first.contains("memory_save"), "{first}");
    assert!(!first.contains("Ingatan yang mungkin"), "belum ada yang bisa diingat: {first}");
    {
        let seen = seen.lock().unwrap();
        let offered: Vec<&str> = seen[0]["tools"].as_array().unwrap().iter().map(|t| t["function"]["name"].as_str().unwrap()).collect();
        assert_eq!(offered, ["memory_save", "memory_search"]);
        assert_eq!(seen[1]["messages"].as_array().unwrap().last().unwrap()["content"], "Tersimpan.");
    }

    let kept: Vec<Value> = site.get("/api/agents/buddy/memories").await.json().await.unwrap();
    assert_eq!(kept.len(), 1);
    assert_eq!(kept[0]["content"], "Pemilik suka kopi hitam");
    let nothing: Vec<Value> = site.get("/api/agents/moka/memories").await.json().await.unwrap();
    assert!(nothing.is_empty());

    // Giliran berikutnya yang menyebut kata yang sama membawa ingatan itu; agen lain tidak.
    site.say("minuman apa yang kusuka, kopi?").await.text().await.unwrap();
    let second = system_of(&seen, 2);
    assert!(second.contains("Ingatan yang mungkin berkaitan") && second.contains("- Pemilik suka kopi hitam"), "{second}");
    site.say_to("moka", "kopi?").await.text().await.unwrap();
    assert!(!system_of(&seen, 3).contains("Pemilik suka"));

    let id = &kept[0]["id"];
    assert_eq!(site.delete(&format!("/api/agents/moka/memories/{id}")).await.status(), StatusCode::NOT_FOUND);
    assert_eq!(site.delete(&format!("/api/agents/buddy/memories/{id}")).await.status(), StatusCode::NO_CONTENT);
    assert_eq!(site.delete(&format!("/api/agents/buddy/memories/{id}")).await.status(), StatusCode::NOT_FOUND);
    site.say("kopi lagi?").await.text().await.unwrap();
    assert!(!system_of(&seen, 4).contains("Pemilik suka"));
}

#[tokio::test]
async fn memory_search_gives_the_model_only_matching_facts() {
    let search = tool_stream("s1", "memory_search", &json!({ "query": "nama server rumah" }));
    let (provider, seen) = scripted_provider(vec![search, text_stream("homey")]).await;
    let (site, app) = site_with(&config_with(provider), &[]).await;
    app.db.add_memory("buddy", "Server rumah bernama homey").unwrap();
    app.db.add_memory("buddy", "Pemilik suka kopi hitam").unwrap();

    site.say("apa yang kamu tahu?").await.text().await.unwrap();
    let found = seen.lock().unwrap()[1]["messages"].as_array().unwrap().last().unwrap()["content"].as_str().unwrap().to_string();
    assert_eq!(found, "- Server rumah bernama homey");
}

#[tokio::test]
async fn an_agent_with_memory_off_sends_no_tools_and_its_own_prompt_only() {
    let (provider, seen) = scripted_provider(vec![text_stream("Guk")]).await;
    let site = site(provider).await;
    site.say("halo").await.text().await.unwrap();

    assert_eq!(system_of(&seen, 0), "Kamu anjing.");
    assert!(seen.lock().unwrap()[0].get("tools").is_none(), "model tanpa dukungan tool tidak boleh dikirimi tools");
}
