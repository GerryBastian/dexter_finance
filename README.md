# Dexter Finance

**Your Money. Your Intelligence.** Asisten keuangan pribadi berbasis AI. Kamu cukup mengetik "Kopi 15rb" atau "Gajian 6 juta", lalu Dexter mencatat dan mengkategorikannya.

## Struktur

| File | Isi |
|---|---|
| `index.html` | Seluruh aplikasi: sistem desain dan 7 layar (mobile-first, layout desktop di ≥1024px) |
| `api/chat.js` | Vercel Function untuk `POST /api/chat`. Memanggil Claude dan mengembalikan draf transaksi atau jawaban |
| `api/health.js` | Vercel Function untuk `GET /api/health`. Status kunci API, email, dan penyimpanan, tanpa pernah mengirim kuncinya |
| `api/sync.js`, `api/notify-test.js`, `api/cron/daily.js` | Pengingat email: simpan ringkasan, kirim email uji, dan kirim pengingat harian 07.00 WIB |
| `lib/` | Kode bersama server: isi email pengingat, Upstash Redis, Resend |
| `vercel.json` | Jadwal Vercel Cron (`0 0 * * *` UTC = 07.00 WIB) |
| `manifest.webmanifest`, `sw.js`, `icon.svg` | Kebutuhan PWA (install ke home screen, buka offline) |

Tanpa kunci API, chat tetap jalan memakai pengenal transaksi bawaan di browser (mode lokal).

## Deploy ke Vercel

### Cara A: lewat GitHub (disarankan)
1. Push folder ini ke repository GitHub baru.
2. Di vercel.com, pilih **Add New → Project**, impor repository tersebut, pilih Framework Preset **Other**, lalu klik **Deploy**.
3. Buka URL hasil deploy. Di halaman Profil, statusnya akan tertulis **Kunci belum dipasang**, dan chat berjalan di mode lokal.

### Cara B: lewat Vercel CLI
```bash
npm i -g vercel
vercel login
vercel --prod
```

## Memasang kunci API Claude

1. Buat kunci di [console.anthropic.com](https://console.anthropic.com) → API Keys.
2. Buka Vercel → Project → **Settings → Environment Variables**, lalu tambahkan:
   - `ANTHROPIC_API_KEY`: kunci dari langkah 1 (wajib)
   - `DEXTER_ACCESS_CODE`: kode bebas (sangat disarankan, lihat di bawah)
   - `CLAUDE_MODEL`: opsional, defaultnya `claude-sonnet-5-5`
3. Buka **Deployments → Redeploy**.
4. Di aplikasi, buka **Profil → Uji koneksi**. Statusnya harus berubah menjadi **Terhubung**.

Kunci API hanya dibaca oleh server. Jangan pernah menaruhnya di `index.html` atau meng-commit-nya ke Git.

### Kenapa perlu `DEXTER_ACCESS_CODE`?
URL Vercel bersifat publik. Tanpa kode akses, siapa pun yang tahu URL-nya bisa memakai kuota Claude milikmu. Jika variabel ini diisi, isi kode yang sama di aplikasi lewat **Profil → Kode akses AI**. Kode itu hanya tersimpan di perangkat tersebut.

## Kemampuan Dexter

Dexter berjalan dalam dua mode. Jika `ANTHROPIC_API_KEY` terpasang, pesan dipahami oleh Claude dengan konteks lengkap: transaksi 45 hari terakhir, total per periode dan kategori, siklus lalu, budget, tagihan, tabungan, dan riwayat chat. Tanpa kunci, skill lokal di browser tetap menjawab.

- **Catat:** satu atau beberapa transaksi sekaligus ("Kopi 15rb dan parkir 5rb"), termasuk pemasukan dan tanggal "kemarin".
- **Analisis:** kategori terboros, total per periode/kategori (hari ini, kemarin, minggu ini/lalu, N hari terakhir, bulan ini/lalu, tahun ini), transaksi terbesar, rata-rata harian, perbandingan dengan siklus lalu, proyeksi sampai gajian, saldo, kapan gajian, rasio tabungan, riwayat.
- **Saran:** tips hemat berbasis data, jatah harian aman, dana darurat, alokasi tabungan.
- **Aksi (selalu dikonfirmasi lewat kartu, bisa diurungkan):** ubah budget, setor ke target tabungan, tandai tagihan lunas, hapus transaksi terakhir.
- **Shortcut chat:** Makan pagi/siang/sore/malam, Kopi, Transport, dll., plus deskripsi yang sering kamu pakai. Mengetuk shortcut mengisi kolom chat dengan nominal terakhir. Atur lewat chip **Atur shortcut**.

## Pengingat email harian

Setiap pukul 07.00 WIB server mengecek tagihan yang jatuh tempo dalam 2 hari dan budget yang mencapai ambang peringatan. Email dikirim hanya jika ada yang perlu diperhatikan.

1. **Resend:** daftar di [resend.com](https://resend.com) memakai email yang akan menerima pengingat, buat API key, lalu isi `RESEND_API_KEY` di Vercel. Tanpa domain sendiri, Resend hanya bisa mengirim ke email pemilik akun Resend.
2. **Upstash Redis:** buka Vercel → project → **Storage** → **Create Database** → **Upstash (Redis)**, lalu hubungkan ke project. Environment variable-nya terisi otomatis.
3. **CRON_SECRET:** isi dengan teks acak yang panjang (disarankan).
4. **Redeploy**, lalu di aplikasi buka **Profil → Email pengingat**, isi email, centang **Kirim pengingat harian**, klik **Simpan**, lalu **Kirim email uji**.

Server hanya menyimpan ringkasan tagihan dan budget. Rincian transaksi tidak pernah dikirim ke server.

## Ekspor laporan PDF

Buka **Profil → Ekspor data** atau ikon unduh di halaman Analitik, pilih periode siklus, lalu klik **Unduh laporan PDF**. Laporan berisi tabel ringkasan, budget per kategori, tagihan rutin, tabungan, dan rincian transaksi.

## Foto profil & kunci PIN

- **Foto profil:** ketuk avatar di **Profil**, lalu pilih foto. Foto dipotong persegi, diperkecil ke 256px, dan disimpan di perangkat ini saja.
- **Kunci PIN:** buka **Profil → Keamanan → Kunci aplikasi dengan PIN** dan buat PIN 4 sampai 6 angka. PIN diminta setiap kali tab atau aplikasi dibuka ulang setelah ditutup, dan setelah 5 menit berada di latar belakang. Salah 5 kali akan dijeda 30 detik.
- PIN disimpan sebagai hash SHA-256 dengan salt di perangkat. Ini kunci layar lokal, bukan akun server. Jika PIN lupa, satu-satunya jalan adalah menghapus data di perangkat tersebut.

## Catatan

- **Data contoh dan data sendiri.** Saat pertama dibuka, aplikasi menampilkan data contoh dengan tanggal demo 18 November 2026. Untuk memakai data sendiri, ketuk **Pakai data saya** di Beranda, buka **Profil → Mulai dengan data saya**, atau ketik "reset" ke Dexter. Setelah itu aplikasi memakai tanggal hari ini.
- **Penyimpanan data.** Data disimpan di localStorage browser, jadi belum tersinkron antar perangkat. Tahap berikutnya adalah menambahkan database dan login.
- **Biaya.** Setiap pesan chat memanggil Claude dengan effort `low` dan `max_tokens` 2048. Pantau penggunaannya di console.anthropic.com.
