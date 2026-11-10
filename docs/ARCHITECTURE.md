# Arsitektur Dawgster

Dawgster adalah satu daemon yang menjalankan beberapa agen AI untuk homelab, dengan dashboard web dan karakter anjing. Idenya berangkat dari [Nouride](https://github.com/nouverse/nouride), tetapi kodenya ditulis sendiri dari nol dan sasarannya satu: melakukan hal yang sama dengan memori dan ukuran yang jauh lebih kecil.

## Aturan penulisan ulang

Nouride berlisensi FSL-1.1-ALv2 (source-available, bukan open source). Dawgster bukan fork dan bukan terjemahannya, jadi aturan ini berlaku untuk setiap perubahan:

- Perilaku boleh dipelajari dari dokumentasi, catatan rilis, dan source publik Nouride. **Kode, teks antarmuka, prompt, dan aset Nouride tidak disalin**, termasuk dalam bentuk terjemahan baris demi baris ke Rust.
- Nama dan merek Nouride, Nouverse, Nourider, dan Nouva tidak dipakai. Karakter kucingnya tidak dipakai; karakter Dawgster digambar sendiri.
- Nougate, gateway LLM milik Nouverse, tertutup dan tidak dibongkar. Dawgster berbicara ke provider lewat protokol terbuka (lihat "Provider LLM").
- Warna tema diambil dari sebuah wallpaper sebagai palet saja. Karakter di wallpaper itu milik pembuatnya dan tidak ditiru.

Dawgster dipakai pribadi dan tidak dijual. Lisensi repo ini belum ditentukan oleh pemiliknya.

## Sasaran yang diukur

Patokan diukur pada Nouride 0.8.29 di homeserver pemilik (x86-64, 10 November 2026), dalam keadaan menganggur:

| | Nouride 0.8.29 (terukur) | Dawgster tahap 0 (terukur) | Sasaran v0 lengkap |
|---|---|---|---|
| Memori proses (RSS) | 101 MB | 5,6 MB | di bawah 30 MB |
| Ukuran binary | 118 MB | 4,7 MB | di bawah 20 MB |
| Thread | 7 | 1 | tidak dijadikan sasaran |

Angka Dawgster tahap 0 belum sebanding: ia baru berisi chat, sedangkan Nouride menjalankan gateway, MCP, jadwal, dan memori. Kolom sasaran adalah target, bukan hasil. Perbandingan yang adil baru ada setelah v0 lengkap.

Cara ukur Dawgster: build rilis di x86-64, lima agen, RSS dibaca dari `ps` saat menganggur (5,8 MB setelah lima giliran chat). Providernya tiruan lewat HTTP biasa, jadi lapisan TLS dan penyimpanan sertifikat belum termuat; dengan provider HTTPS angkanya akan lebih tinggi dan belum diukur.

## Bentuk

```
browser ──HTTP/SSE──▶ dawgster (satu proses, satu thread)
                        ├─ web      dashboard statis yang ditanam di binary + API
                        ├─ llm      klien streaming protokol OpenAI chat completions
                        ├─ db       satu file SQLite (WAL)
                        └─ config   dawgster.toml, diperiksa sekali saat start
```

| Berkas | Isi |
|---|---|
| `src/main.rs` | Argumen, urutan start, sinyal berhenti |
| `src/config.rs` | Membaca dan memeriksa `dawgster.toml`; kunci API diambil dari variabel lingkungan |
| `src/db.rs` | Skema dan kueri SQLite |
| `src/llm.rs` | Klien streaming dan pemotong aliran SSE |
| `src/auth.rs` | Login, sesi, dan kunci setelah tebakan salah |
| `src/web.rs` | Rute HTTP, penjaga sesi, giliran chat, tanda agen sedang sibuk |
| `web/` | Dashboard: HTML, CSS, dan JavaScript biasa tanpa langkah build |
| `web/dogs.js` | Karakter anjing sebagai SVG yang disusun dari bagian-bagian |
| `tests/chat.rs` | Giliran chat dari ujung ke ujung dengan provider tiruan |

## Keputusan yang membuatnya ringan

1. **Rust, satu binary, tanpa runtime.** Nouride membawa runtime Bun di dalam binary-nya. Binary Rust hanya berisi kode yang dipakai.
2. **Satu thread.** Pekerjaan daemon ini menunggu jaringan, bukan menghitung. Runtime `current_thread` cukup, dan tiap thread tambahan memakan memori untuk stack-nya.
3. **Dashboard tanpa framework dan tanpa bundler.** HTML, CSS, dan modul JavaScript biasa, ditanam ke binary dengan `include_str!`. Tidak ada Node atau Bun di mesin build, tidak ada folder aset di server, dan browser hanya memuat beberapa puluh kilobyte. Biayanya: tanpa komponen siap pakai, jadi tiap halaman baru ditulis tangan. Kalau dashboard tumbuh besar, keputusan ini perlu ditinjau ulang.
4. **Satu file SQLite di balik satu Mutex.** Tidak ada pool koneksi dan tidak ada thread penulis. Pada beban homelab, kueri selesai dalam mikrodetik. Biayanya: kueri yang lambat akan menahan seluruh daemon, jadi kueri berat (pencarian memori nanti) harus dipindah ke thread sendiri saat ditambahkan.
5. **Klien LLM ditulis di atas HTTP, tanpa SDK.** Satu protokol (OpenAI chat completions, streaming) menjangkau hampir semua provider dan gateway.
6. **UI terpisah dari daemon lewat API.** Dashboard hanya memakai `/api/*`. Klien lain, misalnya aplikasi desktop, bisa ditambahkan tanpa mengubah daemon.

## Rencana untuk bagian yang paling boros

Dari log Nouride di homeserver, komponen yang paling sering aktif adalah MCP. Di sanalah biaya memori terbesar sebuah mesin agen biasanya berada, karena tiap server MCP stdio adalah proses Node atau Python tersendiri. Rencana Dawgster:

- Server MCP stdio dinyalakan saat pertama kali dipakai dan dimatikan setelah menganggur, bukan hidup terus sejak start.
- Server MCP lewat HTTP didahulukan bila tersedia, karena tidak menambah proses.
- Telegram memakai long polling lewat klien HTTP yang sama, tanpa SDK.
- Jadwal memakai satu timer di dalam proses, dengan isinya di SQLite.
- Memori agen memakai pencarian teks SQLite (FTS5) dulu. Pencarian berdasarkan makna (embedding) ditambahkan hanya bila FTS5 terbukti kurang.

Ini rencana. Belum ada yang dibangun atau diukur.

## Provider LLM

Dawgster tidak punya gateway sendiri. Tiap provider di `dawgster.toml` adalah sebuah `base_url` yang berbicara protokol OpenAI chat completions, dengan kunci opsional dari variabel lingkungan. Kunci tidak pernah ditulis di file config dan tidak tercetak di log.

Protokol asli Anthropic (Messages API) belum didukung.

## Tahapan v0

| Tahap | Isi | Status |
|---|---|---|
| 0 | Daemon, config, database, satu percakapan per agen, chat streaming, dashboard dengan karakter anjing | selesai |
| 1 | Login dashboard | selesai |
| 2 | Tool MCP untuk agen, dengan persetujuan sebelum tool dijalankan | belum |
| 3 | Gateway Telegram | belum |
| 4 | Jadwal dan memori agen | belum |

## Login

Dawgster punya satu pengguna dan satu kata sandi. Tidak ada mode tanpa kata sandi: daemon menolak start bila variabel lingkungan yang disebut `server.password_env` (bawaan `DAWGSTER_PASSWORD`) kosong atau isinya kurang dari 8 karakter.

- **Yang tertutup:** semua rute `/api/*` selain login dan logout. Rute itu dipasang di satu router `private` di `src/web.rs`, di belakang penjaga sesi; rute baru yang memegang data ditambahkan di sana.
- **Yang terbuka:** berkas dashboard (tidak berisi data) dan `/health`, supaya layar login bisa dimuat dan pemantau bisa memeriksa daemon.
- **Sesi:** token acak 256 bit di cookie `HttpOnly; SameSite=Strict`, berlaku 30 hari. `Secure` ditambahkan bila proxy di depan mengirim `X-Forwarded-Proto: https`.
- **Tebakan:** kata sandi dibandingkan dalam waktu tetap. Setelah 5 tebakan salah berturut-turut, login dikunci 60 detik.

Batas yang perlu diketahui:

- Sesi hanya ada di memori. Setiap restart daemon berarti login ulang. Imbalannya, tidak ada token yang tersimpan di disk.
- Kunci tebakan berlaku global, bukan per alamat, karena di belakang proxy semua permintaan datang dari alamat yang sama. Akibatnya orang yang bisa menjangkau halaman login bisa menahan pemilik di luar dengan terus menebak.
- Dawgster tidak menyediakan HTTPS sendiri. Di luar localhost, pasang di belakang proxy yang menyediakannya (misalnya `tailscale serve`); lewat HTTP biasa kata sandi dan cookie berjalan tanpa enkripsi.
- Perlindungan dari permintaan lintas situs bertumpu pada `SameSite=Strict` dan pada API yang hanya menerima JSON. Tidak ada token CSRF terpisah.
- Kata sandi hanya bisa diganti dengan mengubah variabel lingkungan lalu restart, yang sekaligus mengakhiri semua sesi.

## Yang sengaja belum ada

- Beberapa percakapan per agen, menghapus percakapan, dan mengubah agen dari dashboard. Agen diatur di `dawgster.toml` dan dibaca saat start.
- Markdown di gelembung chat. Jawaban ditampilkan sebagai teks biasa.
- Tema gelap.
- Pemangkasan riwayat berdasarkan jumlah token. Yang dikirim ke model adalah 40 pesan terakhir, berapa pun panjangnya.

## Menguji

```bash
cargo test
```

Tes di `tests/chat.rs` menjalankan Dawgster melawan provider tiruan dan memeriksa aliran jawaban, isi yang dikirim ke model, apa yang tersimpan, kegagalan provider, dan penolakan giliran kedua. Tes di `tests/auth.rs` memeriksa bahwa data tertutup tanpa sesi, lalu login, logout, atribut cookie, dan kunci setelah tebakan salah. Perubahan perilaku membawa tes, dan tesnya dibuktikan dengan merusak perubahannya lalu melihat tes itu gagal.
