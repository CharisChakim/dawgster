# Dawgster

Daemon multi-agen AI yang ringan untuk homelab, dengan dashboard web dan karakter anjing. Satu binary Rust, satu file SQLite.

Yang ada di v0:

- Chat streaming dengan agen lewat dashboard, di belakang login.
- Tool MCP (proses lokal atau server jauh), dengan izin pemilik sebelum dijalankan.
- Bot Telegram per agen.
- Jadwal cron, dengan hasil yang bisa diteruskan ke Telegram.
- Ingatan jangka panjang per agen.

Rancangan, batas tiap fitur, dan yang sengaja belum ada: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Menjalankan

```bash
cp dawgster.example.toml dawgster.toml
```

Sesuaikan `dawgster.toml`. Rahasia diberikan lewat variabel lingkungan, bukan lewat file config:

```bash
DAWGSTER_PASSWORD=... DAWGSTER_LLM_KEY=... cargo run --release
```

Dashboard ada di `http://127.0.0.1:18400`.

Dawgster tidak menyediakan HTTPS sendiri. Untuk membukanya di luar localhost, pasang di belakang proxy yang menyediakan HTTPS.

## Menguji

```bash
cargo test
```

Tesnya butuh `python3`.
