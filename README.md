# Dawgster

Dawgster membantu kamu mengelola tim agen AI di server rumah. Buka Office untuk melihat siapa yang sedang bekerja, lanjutkan percakapan dari riwayat, atau buka Inbox untuk menjawab permintaan agen.

**[Coba dashboard Dawgster](https://github.com/CharisChakim/dawgster/tree/dawgster-dev#run-from-source)** · [Panduan koneksi model](https://github.com/CharisChakim/dawgster/tree/dawgster-dev#connect-a-model) · [Ganti avatar](https://github.com/CharisChakim/dawgster/tree/dawgster-dev#customize-an-agent)

[![Tampilan Home dengan Scout, Office dan Inbox menggunakan data contoh](https://raw.githubusercontent.com/CharisChakim/dawgster/dawgster-dev/docs/preview/dawgster.png)](https://github.com/CharisChakim/dawgster/tree/dawgster-dev)

## Pilih versi

| Branch | Isi | Mulai dari |
| --- | --- | --- |
| [`dawgster-dev`](https://github.com/CharisChakim/dawgster/tree/dawgster-dev) | Dashboard pada gambar, Office, profil agen, kuota provider dan otomasi. Versi ini memakai Bun dan dikembangkan dari [Nouride](https://github.com/nouverse/nouride). | [Instalasi dan lisensi](https://github.com/CharisChakim/dawgster/blob/dawgster-dev/README.md) |
| `main` | Prototipe Rust dengan satu program server dan satu database SQLite. | [Panduan Rust](#jalankan-prototipe-rust) |

Kedua versi memiliki format konfigurasi dan penyimpanan sendiri. Gunakan direktori terpisah untuk setiap versi.

## Jalankan prototipe Rust

Prototipe ini mendukung chat dengan respons langsung di dashboard, bot Telegram per agen, akses alat MCP dengan persetujuan pemilik, jadwal cron dan ingatan jangka panjang. Baca [arsitektur dan batas fitur](docs/ARCHITECTURE.md) untuk detailnya.

Salin konfigurasi contoh, lalu sesuaikan `dawgster.toml`.

```sh
cp dawgster.example.toml dawgster.toml
```

Sediakan `DAWGSTER_PASSWORD` dan `DAWGSTER_LLM_KEY` melalui variabel lingkungan. Simpan nilainya di luar repo. Jalankan server dari branch `main`.

```sh
cargo run --release
```

Buka [dashboard Rust](http://127.0.0.1:18400). Gunakan proksi yang menyediakan HTTPS jika server dapat diakses dari luar komputer ini.

## Uji prototipe Rust

Tes memerlukan `python3`.

```sh
cargo test
```
