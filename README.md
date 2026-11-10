# Dawgster

Daemon multi-agen AI yang ringan untuk homelab, dengan dashboard web dan karakter anjing. Satu binary Rust, satu file SQLite.

Status: tahap 0. Yang sudah ada: chat streaming dengan agen lewat dashboard. Yang belum: login, tool MCP, Telegram, jadwal, dan memori. Rancangan dan tahapannya ada di [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Menjalankan

```bash
cp dawgster.example.toml dawgster.toml
```

Isi `base_url` dan `model` di `dawgster.toml`, lalu:

```bash
DAWGSTER_LLM_KEY=... cargo run --release
```

Dashboard ada di `http://127.0.0.1:18400`.

**Belum ada login.** Jangan buka alamat ini ke jaringan sebelum tahap login selesai.

## Menguji

```bash
cargo test
```
