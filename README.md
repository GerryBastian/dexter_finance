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

## Pengingat email harian

Setiap pukul 07.00 WIB server mengecek tagihan yang jatuh tempo dalam 2 hari dan budget yang mencapai ambang peringatan. Email dikirim hanya jika ada yang perlu diperhatikan.

1. **Resend:** daftar di [resend.com](https://resend.com) memakai email yang akan menerima pengingat, buat API key, lalu isi `RESEND_API_KEY` di Vercel. Tanpa domain sendiri, Resend hanya bisa mengirim ke email pemilik akun Resend.
2. **Upstash Redis:** buka Vercel → project → **Storage** → **Create Database** → **Upstash (Redis)**, lalu hubungkan ke project. Environment variable-nya terisi otomatis.
3. **CRON_SECRET:** isi dengan teks acak yang panjang (disarankan).
4. **Redeploy**, lalu di aplikasi buka **Profil → Email pengingat**, isi email, centang **Kirim pengingat harian**, klik **Simpan**, lalu **Kirim email uji**.

Server hanya menyimpan ringkasan tagihan dan budget. Rincian transaksi tidak pernah dikirim ke server.

## Ekspor laporan PDF

Buka **Profil → Ekspor data** atau ikon unduh di halaman Analitik, pilih periode siklus, lalu klik **Unduh laporan PDF**. Laporan berisi tabel ringkasan, budget per kategori, tagihan rutin, tabungan, dan rincian transaksi.

## Catatan

- **Data contoh dan data sendiri.** Saat pertama dibuka, aplikasi menampilkan data contoh dengan tanggal demo 18 November 2026. Untuk memakai data sendiri, ketuk **Pakai data saya** di Beranda, buka **Profil → Mulai dengan data saya**, atau ketik "reset" ke Dexter. Setelah itu aplikasi memakai tanggal hari ini.
- **Penyimpanan data.** Data disimpan di localStorage browser, jadi belum tersinkron antar perangkat. Tahap berikutnya adalah menambahkan database dan login.
- **Biaya.** Setiap pesan chat memanggil Claude dengan effort `low` dan `max_tokens` 2048. Pantau penggunaannya di console.anthropic.com.
