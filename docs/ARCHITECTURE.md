# Arsitektur Dawgster

Dawgster adalah satu daemon yang menjalankan beberapa agen AI untuk homelab, dengan dashboard web dan karakter anjing. Idenya berangkat dari [Nouride](https://github.com/nouverse/nouride), tetapi kodenya ditulis sendiri dari nol dan sasarannya satu: melakukan hal yang sama dengan memori dan ukuran yang jauh lebih kecil.

## Aturan penulisan ulang

Nouride berlisensi FSL-1.1-ALv2 (source-available, bukan open source). Dawgster bukan fork dan bukan terjemahannya, jadi aturan ini berlaku untuk setiap perubahan:

- Perilaku boleh dipelajari dari dokumentasi, catatan rilis, dan source publik Nouride. **Kode, teks antarmuka, prompt, dan aset Nouride tidak disalin**, termasuk dalam bentuk terjemahan baris demi baris ke Rust.
- Nama dan merek Nouride, Nouverse, Nourider, dan Nouva tidak dipakai. Karakter kucingnya tidak dipakai; karakter Dawgster digambar sendiri.
- Nougate, gateway LLM milik Nouverse, tertutup dan tidak dibongkar. Dawgster berbicara ke provider lewat protokol terbuka (lihat "Provider LLM").
- Warna tema diambil dari sebuah wallpaper sebagai palet saja. Karakter di wallpaper itu milik pembuatnya dan tidak ditiru.

Dawgster dipakai pribadi dan tidak dijual. Lisensi repo ini belum ditentukan oleh pemiliknya.

## Yang diukur

Nouride 0.8.29 diukur di homeserver pemilik (x86-64, 10 November 2026) saat menganggur. Dawgster diukur dari build rilis di mesin pengembangan, dengan dua agen, satu server MCP stdio, dan satu jadwal.

| | Nouride 0.8.29 | Dawgster v0 |
|---|---|---|
| Memori proses (RSS) saat menganggur | 101 MB | 6,0 MB |
| Memori setelah beberapa giliran chat dan satu tool | tidak diukur | 6,3 MB |
| Ukuran binary | 118 MB | 5,1 MB |
| Thread | 7 | 1 |

Batas perbandingan ini:

- Dawgster diukur dengan provider tiruan lewat HTTP biasa. Dengan provider HTTPS, lapisan TLS dan penyimpanan sertifikat ikut termuat; angkanya akan lebih tinggi dan belum diukur.
- Nouride punya jauh lebih banyak fitur (lihat "Yang sengaja belum ada"). Angka di atas membandingkan dua program yang cakupannya berbeda.
- Proses server MCP dihitung terpisah. Server tiruan untuk tes (Python) memakai 10,8 MB selama hidup, dan dimatikan sekitar 24 detik setelah tool terakhir pada `idle_seconds = 20`.

## Bentuk

```
browser ──HTTP/SSE──▶ ┌──────────────── dawgster (satu proses, satu thread) ────────────────┐
Telegram ◀─long poll─ │ web       dashboard statis + API, di belakang penjaga sesi            │
timer menit ────────▶ │ telegram  satu bot per agen                                           │
                      │ schedule  cron, sekali per menit                                      │
                      │    └─▶ agent   satu giliran: model ⇄ tool sampai jawaban akhir         │
                      │           ├─▶ llm   protokol OpenAI chat completions, streaming ──────┼──▶ provider
                      │           ├─▶ mcp   stdio (proses anak) atau HTTP ───────────────────┼──▶ server MCP
                      │           └─▶ db    satu file SQLite: pesan, ingatan, jalan jadwal    │
                      └───────────────────────────────────────────────────────────────────────┘
```

| Berkas | Isi |
|---|---|
| `src/main.rs` | Argumen, urutan start, tugas latar, sinyal berhenti |
| `src/app.rs` | Keadaan bersama: config, database, klien HTTP, kunci giliran per agen, izin yang menunggu |
| `src/config.rs` | Membaca dan memeriksa `dawgster.toml`; semua rahasia diambil dari variabel lingkungan |
| `src/db.rs` | Skema dengan migrasi berurutan, dan semua kueri |
| `src/llm.rs` | Klien streaming, pemotong aliran SSE, penyusun pemanggilan tool |
| `src/agent.rs` | Putaran giliran, daftar tool per agen, izin, tool ingatan, pembersih riwayat |
| `src/mcp.rs` | Klien MCP stdio dan HTTP, penyimpanan daftar tool, penyapu proses menganggur |
| `src/telegram.rs` | Long polling, daftar pengguna yang dilayani, pengiriman jawaban |
| `src/schedule.rs` | Pengurai cron, hitungan kalender, timer menit |
| `src/auth.rs` | Login, sesi, dan kunci setelah tebakan salah |
| `src/web.rs` | Rute HTTP dan penjaga sesi |
| `web/` | Dashboard: HTML, CSS, dan JavaScript biasa tanpa langkah build |
| `tests/` | Tes ujung ke ujung melawan provider, server MCP, dan Bot API tiruan |

## Keputusan yang membuatnya ringan

1. **Rust, satu binary, tanpa runtime.** Nouride membawa runtime Bun di dalam binary-nya. Binary Rust hanya berisi kode yang dipakai.
2. **Satu thread.** Pekerjaan daemon ini menunggu jaringan, bukan menghitung. Runtime `current_thread` cukup, dan tiap thread tambahan memakan memori untuk stack-nya.
3. **Proses server MCP hidup hanya saat sebuah tool dipanggil.** Ini bagian paling boros dari sebuah mesin agen: tiap server stdio adalah proses Node atau Python tersendiri. Dawgster tidak menyalakannya saat start. Daftar tool diambil sekali lalu disimpan di memori, jadi agen tetap tahu tool apa yang ada setelah prosesnya dimatikan. Proses dinyalakan lagi hanya ketika tool benar-benar dipanggil, dan dimatikan setelah `idle_seconds` menganggur.
4. **Dashboard tanpa framework dan tanpa bundler.** HTML, CSS, dan modul JavaScript biasa, ditanam ke binary dengan `include_str!`. Tidak ada Node atau Bun di mesin build, dan browser hanya memuat beberapa puluh kilobyte. Biayanya: tiap halaman baru ditulis tangan. Kalau dashboard tumbuh besar, keputusan ini perlu ditinjau ulang.
5. **Satu file SQLite di balik satu Mutex.** Tidak ada pool koneksi dan tidak ada thread penulis. Biayanya: kueri yang lambat menahan seluruh daemon. Pencarian ingatan memakai indeks FTS5, yang cepat pada ribuan baris; pada jumlah yang jauh lebih besar belum diukur.
6. **Tanpa SDK dan tanpa basis data zona waktu.** Klien LLM, MCP, dan Telegram ditulis langsung di atas satu klien HTTP. Jadwal memakai selisih UTC yang tetap dan hitungan kalender sendiri.
7. **UI terpisah dari daemon lewat API.** Dashboard hanya memakai `/api/*`, jadi klien lain bisa ditambahkan tanpa mengubah daemon.

## Giliran agen

Dashboard, Telegram, dan jadwal memakai putaran yang sama di `src/agent.rs`:

1. Pesan masuk disimpan. Prompt sistem disusun dari milik agen, catatan ingatan, dan ingatan yang berkaitan dengan pesan itu.
2. Model dipanggil dengan riwayat dan daftar tool. Bila ia menjawab dengan teks, giliran selesai.
3. Bila ia meminta tool, tiap tool dijalankan (setelah izin, bila perlu) dan hasilnya disimpan. Lalu kembali ke langkah 2, paling banyak 8 kali.

Hal yang dijaga:

- **Satu giliran per agen pada satu waktu.** Dashboard menolak pesan bila agen sedang menjawab; Telegram dan jadwal menunggu.
- **Tiap kanal punya percakapannya sendiri:** `dashboard`, `telegram:<chat>`, dan `schedule:<id>`. Ingatan jangka panjang yang menghubungkannya.
- **Riwayat dibersihkan sebelum dikirim.** Provider menolak percakapan yang pemanggilan tool-nya tidak lengkap, dan penolakan itu akan terulang di tiap giliran berikutnya. Pemanggilan yang hasilnya tidak tersimpan (giliran terhenti di tengah) dan potongan di awal jendela riwayat dibuang.
- **Kegagalan tool menjadi teks untuk model,** bukan kegagalan giliran, supaya model bisa menjelaskannya atau mencoba cara lain.

## Tool MCP

Server didaftarkan di `[[mcp]]`, dan tiap agen menyebut server mana yang boleh ia pakai. Dua jalur didukung: proses lokal lewat stdio (`command`) dan server jauh lewat HTTP (`url`).

- **Izin.** Bawaannya `approval = "always"`: sebelum tool dijalankan, dashboard menampilkan nama tool dan argumennya, dan pemilik memilih Izinkan atau Tolak. Permintaan yang tidak dijawab 5 menit dianggap ditolak. `approval = "never"` menjalankan tool server itu tanpa bertanya.
- **Tanpa dashboard, tool berizin ditolak.** Giliran dari Telegram dan jadwal tidak punya tempat bertanya, jadi tool `approval = "always"` tidak dijalankan di sana dan model diberi tahu alasannya. Server yang harus bisa dipakai dari Telegram atau jadwal perlu `approval = "never"`.
- **Lingkungan proses.** Proses server hanya menerima `PATH`, `HOME`, `LANG`, `USER`, dan nama yang disebut di `env`. Lingkungan daemon berisi kata sandi dashboard dan kunci provider, jadi tidak diwariskan.
- **Nama tool** di sisi model adalah `<server>__<tool>`. Tool yang namanya tidak bisa dipakai protokol OpenAI dilewati dan dicatat di log.
- **Batas.** Hasil tool lebih dari 20.000 karakter dipotong. Tool yang tidak menjawab 120 detik dihentikan dan tidak diulang, karena mungkin sudah berjalan. Hanya tool yang didukung; resource dan prompt MCP tidak.

## Telegram

Satu bot per agen (`[[telegram]]`), lewat long polling.

- **Hanya pemilik yang dilayani.** `allowed_users` wajib diisi dengan ID pengguna Telegram. Orang lain mendapat penolakan yang menyebut ID-nya (supaya pemilik tahu angka mana yang harus didaftarkan), dan pesannya tidak sampai ke model.
- **Hanya obrolan pribadi dan hanya teks.** Grup diabaikan. Foto, suara, dan berkas dijawab dengan pemberitahuan.
- Jawaban dikirim sebagai teks polos setelah giliran selesai, dipotong per 4000 karakter. Tidak ada streaming ke Telegram.
- Pesan yang masuk saat daemon mati dilayani saat hidup lagi, selama Telegram masih menyimpannya.

## Jadwal

`[[schedules]]` mengirim sebuah `prompt` ke agen setiap kali ekspresi cron-nya jatuh tempo, dan bisa meneruskan hasilnya ke Telegram.

- Cron lima kolom dengan `*`, angka, rentang, daftar, dan langkah. Nama bulan dan hari tidak didukung.
- Waktu dihitung dengan `server.utc_offset`, selisih yang tetap. Itu tepat untuk WIB; di zona dengan waktu musim panas, jadwal bergeser satu jam selama setengah tahun.
- Satu menit dijalankan paling banyak sekali, juga bila daemon restart di dalam menit itu. Menit yang terlewat saat daemon mati tidak dikejar.
- Jadwal ditulis di config, bukan dibuat dari dashboard atau oleh agen. Dashboard menampilkan hasil jalan terakhirnya; 50 jalan terakhir per jadwal disimpan.

## Ingatan

Tiap agen punya ingatan jangka panjang sendiri di SQLite, dengan pencarian kata (FTS5).

- **Menyimpan:** model memanggil tool `memory_save`, satu fakta per panggilan.
- **Mengingat:** di tiap giliran, lima ingatan yang paling cocok dengan kata-kata pesan masuk disisipkan ke prompt sistem. Model juga bisa mencari sendiri dengan `memory_search`.
- **Mengelola:** dashboard menampilkan ingatan tiap agen dan bisa menghapusnya. Ingatan yang salah akan terus ikut ke prompt sampai dihapus.
- Pencarian berdasarkan kata, bukan makna: "minuman" tidak menemukan ingatan tentang "kopi". Pencarian berdasarkan makna (embedding) tidak dibangun.
- `memory = false` pada agen mematikan semuanya, untuk model yang tidak mendukung tool.

## Provider LLM

Dawgster tidak punya gateway sendiri. Tiap provider di `dawgster.toml` adalah sebuah `base_url` yang berbicara protokol OpenAI chat completions, dengan kunci opsional dari variabel lingkungan. Protokol asli Anthropic (Messages API) belum didukung.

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

## Rahasia

Kata sandi dashboard, kunci provider, token Bearer server MCP, dan token bot Telegram semuanya disebut di config sebagai **nama variabel lingkungan**, tidak pernah sebagai nilai. Nilainya tidak ikut tercetak lewat format debug, dan galat HTTP ke Telegram dibersihkan dari URL-nya karena token bot ada di sana.

## Yang sengaja belum ada

Dibanding Nouride, v0 ini tidak punya:

- Discord dan WhatsApp; grup; pesan selain teks.
- Agen, server MCP, dan jadwal yang dibuat atau diubah dari dashboard. Semuanya di `dawgster.toml` dan dibaca saat start.
- Beberapa percakapan per agen, menghapus percakapan, dan melihat percakapan Telegram atau jadwal dari dashboard.
- Basis pengetahuan dokumen, skill, misi, agen pembantu, webhook, dan beberapa pengguna.
- Pembaruan otomatis, dan paket instalasi (unit systemd, image Docker).
- Markdown di gelembung chat, tema gelap, dan pilihan karakter dari dashboard.
- Pemangkasan riwayat berdasarkan jumlah token. Yang dikirim ke model adalah 40 pesan terakhir, berapa pun panjangnya.

## Menguji

```bash
cargo test
```

Tesnya butuh `python3` untuk server MCP tiruan di `tests/fixtures/mock_mcp.py`.

| Berkas | Yang diperiksa |
|---|---|
| `tests/chat.rs` | Aliran jawaban, isi yang dikirim ke model, apa yang tersimpan, kegagalan provider, penolakan giliran kedua |
| `tests/auth.rs` | Data tertutup tanpa sesi, login, logout, atribut cookie, kunci setelah tebakan salah |
| `tests/tools.rs` | Tool stdio dan HTTP, izin dan penolakan, batas langkah, lingkungan proses, penyapu proses menganggur, sesi HTTP yang hilang |
| `tests/telegram.rs` | Siapa yang dilayani, pemotongan jawaban, penolakan tool berizin, kegagalan yang dikabarkan |
| `tests/memory.rs` | Menyimpan, mengingat di giliran lain, pemisahan per agen, menghapus, agen tanpa ingatan |
| `tests/schedule.rs` | Jatuh tempo menurut waktu setempat, sekali per menit, hasil ke Telegram, kegagalan yang tercatat |

Yang **tidak** diuji: provider LLM sungguhan, Bot API Telegram sungguhan, dan server MCP sungguhan. Semua tes memakai tiruan yang ditulis dari dokumentasi protokolnya.

Perubahan perilaku membawa tes, dan tesnya dibuktikan dengan merusak perubahannya lalu melihat tes itu gagal.
