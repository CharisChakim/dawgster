# Dawgster

Daemon multi-agen AI yang ringan untuk homelab, dengan dashboard web dan karakter anjing. Satu binary Rust, satu file SQLite.

Status: tahap 1. Yang sudah ada: login dashboard dan chat streaming dengan agen. Yang belum: tool MCP, Telegram, jadwal, dan memori. Rancangan dan tahapannya ada di [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Menjalankan

```bash
cp dawgster.example.toml dawgster.toml
```

Isi `base_url` dan `model` di `dawgster.toml`. Kata sandi dashboard (minimal 8 karakter) dan kunci provider diberikan lewat variabel lingkungan, bukan lewat file config:

```bash
DAWGSTER_PASSWORD=... DAWGSTER_LLM_KEY=... cargo run --release
```

Dashboard ada di `http://127.0.0.1:18400`.

Dawgster tidak menyediakan HTTPS sendiri. Untuk membukanya di luar localhost, pasang di belakang proxy yang menyediakan HTTPS. Batas login lainnya ada di bagian "Login" dokumen arsitektur.

## Menguji

```bash
cargo test
```
