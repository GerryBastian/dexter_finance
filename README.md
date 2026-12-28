# Dexter Finance

**Your Money. Your Intelligence.** Asisten keuangan pribadi berbasis AI. Kamu cukup mengetik "Kopi 15rb" atau "Gajian 6 juta", lalu Dexter mencatat dan mengkategorikannya.

## Struktur

| File | Isi |
|---|---|
| `index.html` | Seluruh aplikasi: sistem desain dan 7 layar (mobile-first, layout desktop di ≥1024px) |
| `api/chat.js` | Vercel Function untuk `POST /api/chat`. Memanggil Gemini dan mengembalikan draf transaksi atau jawaban |
| `api/health.js` | Vercel Function untuk `GET /api/health`. Status kunci API, email, dan penyimpanan, tanpa pernah mengirim kuncinya |
| `api/vault.js` | Sinkron & cadangan otomatis terenkripsi (server hanya menyimpan data terenkripsi) |
| `api/sync.js`, `api/notify-test.js`, `api/cron/daily.js` | Pengingat email: simpan ringkasan, kirim email uji, dan kirim pengingat harian 07.00 WIB |
| `lib/` | Kode bersama server: isi email pengingat, Upstash Redis, Resend |
| `vercel.json` | Jadwal Vercel Cron: email pagi `0 0 * * *` UTC (07.00 WIB) dan malam `0 13 * * *` UTC (20.00 WIB), lima slot push harian, dan recap mingguan `0 12 * * 0` UTC (Minggu 19.00 WIB) |
| `assets/brands/` | Logo bank, e-wallet, toko, operator, dan layanan (`brands.json` + file logo) |
| `scripts/fetch-logos.mjs` | Unduh ulang logo dan perbarui daftar merek di `index.html` |
| `manifest.webmanifest`, `sw.js`, `icon.svg`, `icons/` | Kebutuhan PWA: ikon aplikasi (sumber `icons/icon-source.svg`, PNG 180/192/512/1024 untuk iPhone & Android), install ke home screen, buka offline |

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

## Memasang kunci API Gemini

1. Buat kunci di [Google AI Studio](https://aistudio.google.com/apikey) → **Create API key** (ada kuota gratis).
2. Buka Vercel → Project → **Settings → Environment Variables**, lalu tambahkan:
   - `GEMINI_API_KEY`: kunci dari langkah 1 (wajib). Hapus `ANTHROPIC_API_KEY` yang lama, sudah tidak dipakai.
   - `DEXTER_ACCESS_CODE`: kode bebas (sangat disarankan, lihat di bawah)
   - `GEMINI_MODEL`: opsional, defaultnya `gemini-flash-latest` (alias Google untuk Gemini Flash terbaru). Bisa diisi mis. `gemini-2.5-pro` untuk jawaban lebih dalam.
3. Buka **Deployments → Redeploy**.
4. Di aplikasi, buka **Profil → Uji koneksi**. Statusnya harus berubah menjadi **Terhubung**.

Kunci API hanya dibaca oleh server. Jangan pernah menaruhnya di `index.html` atau meng-commit-nya ke Git.

### Kenapa perlu `DEXTER_ACCESS_CODE`?
URL Vercel bersifat publik. Tanpa kode akses, siapa pun yang tahu URL-nya bisa memakai kuota Gemini milikmu. Jika variabel ini diisi, isi kode yang sama di aplikasi lewat **Profil → Kode akses AI**. Kode itu hanya tersimpan di perangkat tersebut.

## Beranda ringkas: kartu per akun & menu utama

- **Kartu utama (Total saldo):** hitam bertekstur serbuk halus dengan cahaya biru menyilang, chip, dan ikon nirkabel. Setiap aplikasi dibuka, yang tampil dulu sisi hitam dengan inisial namamu, serta logo, chip, dan nama yang tampak terukir, dan nama di kartu (Profil → Nama di kartu); ketuk untuk berbalik ke saldo. Ketuk sisi saldo di mana saja untuk membaliknya lagi. Ikon mata juga membalik kartu, sekaligus menyembunyikan semua nominal. Semua kartu punya kilau tiap 6 detik (mati bila perangkat memakai mode kurangi gerakan).
- **Kartu per akun (seperti kartu bank):** tiap akun tampil sebagai kartu ATM/debit sesuai banknya (rasio 85,6 × 54 mm): **logo asli bank** di kotak putih + nama bank di kiri atas, chip emas/perak, saldo di kiri bawah, logo Mastercard/VISA (atau NFC untuk e-wallet & tunai) di kanan bawah, dan motif berwarna khas tiap bank (`CARD_ART`). Logo beresolusi terlalu rendah otomatis disembunyikan (`rcLogoCheck`) supaya tidak buram; logo BCA memakai SVG vektor resmi (Wikimedia Commons) sehingga tajam. Kartu dibuat **berkilau** (pantulan diagonal, sorotan sudut, tepi berkilat, chip logam, dan kilatan cahaya sekali saat halaman dibuka atau kartu disentuh) dan **rapi**: motif memudar ke kiri sehingga logo, nama bank, dan saldo tidak tertimpa, tanpa label tambahan kecuali kartu utang (bertanda KREDIT, menampilkan sisa utang) dan piutang. Di Beranda kartunya bisa digeser (kartu pertama = total, bisa dibalik); ketuk kartu untuk rincian akun.
- **Avatar di chat:** foto/inisial profilmu tampil di samping setiap pesanmu (kanan, sejajar avatar Dexter di kiri) dan di header chat; ketuk avatar di header untuk membuka Profil.
- **Susunan Beranda:** catatan yang menunggu disimpan → kartu akun (kartu utama, BCA, lalu saldo terbesar) → Lika-liku hari ini → Menu utama → Aman dibelanjakan → Kata Dexter → transaksi & tagihan.
- **Lika-liku hari ini:** sisa jatah belanja hari ini, pemasukan, dan pengeluaran hari ini (`todayInfo`). Deretan garis biru menunjukkan sisa jatah (kosong bila lewat) dan hanya menghitung belanja harian; tagihan, kebutuhan tetap, dan liburan ditulis terpisah. Ketuk Pengeluaran untuk melihat daftarnya.
- **Pemilih sendiri:** semua dropdown, tanggal, dan bulan memakai panel bergaya aplikasi (`openPick`), bukan bawaan HP. Elemen aslinya tetap dipakai untuk nilai dan event, jadi `<select>` atau `<input type="date">` baru otomatis ikut.
- **Kalender Budget:** tiap tanggal menampilkan total pengeluaran hari itu.
- **Logo:** dompet berbentuk huruf D dengan kartu dan bintang. Sumbernya `icons/icon-source.svg`; versi dalam aplikasi ada di `<symbol id="logo">`. Versi tanpa latar untuk permukaan gelap ada di `<symbol id="mark">` (header, navigasi, chat, layar pembuka) dan versi putihnya `mark-w` (kartu utama dan permukaan navy). `logo` berlatar hanya untuk PDF. Inisial besar di kartu digambar di `glyphSVG`. Layar pembuka digambar dari halaman terbaru, jadi ikut berubah tiap deploy. Ikon tab browser ada di `icons/favicon-dompet.*`; naikkan angka `?v=` di `index.html` dan `manifest.webmanifest` bila gambarnya berubah supaya browser tidak memakai yang lama. Ikon di layar utama iPhone dikunci iOS saat aplikasi ditambahkan dan hanya berganti bila ditambahkan ulang.
- **Navigasi bawah:** Beranda, Akun, Dexter, Transaksi, Profil. Budget dan Tabungan dibuka dari Menu utama.
- **Menu utama:** grid 4×2 berisi shortcut. Ada 7 menu yang bisa dipilih lewat **Ubah** (bawaannya Budget, Tabungan, Analitik, Kondisi, Transfer, Kekayaan, Mentor AI; Akun, Transaksi, dan Profil tidak dimasukkan karena sudah ada di navigasi bawah), dan kotak ke-8 selalu **Lainnya**.
- **Semua menu** (`#menu`): semua shortcut fitur, plus kartu yang dulu memenuhi Beranda (quest, level & tantangan, pelajaran Fondasi, Wrapped, recap, kondisi keuangan, rumus kaya, ringkasan bulan ini).
- **Akun** (`#akun`, dari menu Akun): kartu "Total kekayaan" (nominal, porsi tiap akun, siap pakai, tabungan, utang), lalu semua kartu akun dalam grid 2 kolom (3 kolom di layar lebar), dikelompokkan Dompet & rekening serta Utang & piutang, diawali ringkasan total dan persebaran saldo, lalu aksi pindah dana, utang/piutang, cocokkan saldo, dan kekayaan bersih.
- **Catat lewat chat lebih aman:** kartu yang belum disimpan ditandai “Belum disimpan” dan bisa disimpan dengan membalas “ya” / “simpan”. Hasil Gemini dicek silang dengan pesan asli (tanggal, kategori, potong saldo), dan bila Gemini lupa mengirim aksinya dipakai hasil baca lokal. Kartu yang tersimpan menampilkan jatah makan terpakai hari ini, atau keterangan bila masuk budget liburan/paylater.
- **Mode lokal tanpa internet:** aplikasi tetap terbuka dan pencatatan lewat chat tetap jalan (dibaca di HP). Bila Gemini lambat lebih dari 12 detik untuk catatan yang sudah jelas, hasil lokal langsung dipakai. Saat internet kembali, Gemini tersambung lagi dan cadangan disinkronkan.
- **Gaya singkat:** “makan pagi 13 makan siang 17 makan malam 17 tanggal 28” dibaca sebagai tiga transaksi (ribuan), juga tanpa Gemini. Bila model Gemini utama penuh (503/429), server otomatis pindah ke model cadangan.
- **Kartu Aman dibelanjakan** menampilkan sisa uang makan sampai gajian, serta sisa dan terpakai dari jatah total hari ini.
- **Bayar utang di luar budget:** “ganti uang teman 200rb” / “bayar utang ke Budi 200rb” memotong saldo tanpa memotong budget dan jatah harian. Bisa diatur di kartu chat atau detail transaksi. Beranda menampilkan uang yang memotong saldo di luar angka Pengeluaran (bayar utang, liburan, dipinjamkan).
- Beranda kini hanya berisi kartu saldo, aman dibelanjakan (termasuk sisa jatah makan hari ini), menu utama, mode traveling bila aktif, satu nudge, transaksi terakhir, dan 3 tagihan terdekat.

## Dompet & rekening

- Beranda menampilkan **persebaran uang** di semua akun: rekening bank, e-wallet, dan tunai, lengkap dengan porsi tiap akun.
- Data contoh: BCA (rekening utama, gaji masuk), SeaBank (tabungan), Tunai, dan GoPay. Akun bisa ditambah, diubah, atau dihapus lewat **Tambah akun** atau dengan mengetuk akunnya.
- **Kegunaan akun** bisa diatur sendiri (teks bebas atau pilihan cepat: Transaksi harian, Dana darurat, Tabungan, Belanja online, dll.) dan tampil di bawah nama akun. Memilih Tabungan/Dana darurat/Investasi otomatis menandai akun sebagai akun tabungan.
- **Pindah dana** untuk tarik tunai, top up e-wallet, atau setor ke rekening tabungan. Total uang tidak berubah. Pindah ke akun tabungan otomatis dicatat sebagai **setoran tabungan** (masuk hitungan Tabungan dan progres target di akun itu).
- **Top up e-wallet/e-money** (GoPay, OVO, DANA, TapCash, Flazz, Brizzi, e-money) dicatat sebagai pindah dana, bukan pengeluaran. Kalau akunnya belum ada, Dexter menawarkan kartu **Tambah akun & pindah dana**. Ketik "… sebagai pengeluaran" kalau saldonya memang tidak mau dilacak. Top up game tetap Hiburan.
- Menghapus akun tidak menghapus riwayat: transaksinya dipindah ke rekening utama dengan keterangan "semula …", dan bisa diurungkan.
- Mengoreksi saldo akun tercatat di bagian **Koreksi saldo** laporan PDF.
- Setiap transaksi tercatat di sebuah akun. Dexter mengenali "pakai GoPay", "cash", "top up gopay 100rb", atau "tarik tunai 200rb".
- "Total saldo" = semua akun. "Siap pakai" = semua akun kecuali akun tabungan; angka ini yang dipakai untuk menghitung "Aman dibelanjakan".

## Logo merek

163 merek terdaftar di `assets/brands/brands.json`: bank, e-wallet, minimarket, kopi, restoran, ojol, transportasi, operator seluler, internet, listrik, kesehatan, dan langganan. Logo otomatis muncul saat deskripsi transaksi atau tagihan menyebut mereknya (mis. "Fore 30rb", "Indomaret"). Merek tanpa file logo tampil sebagai monogram dengan warna merek.

Untuk menambah merek: tambahkan entri di `brands.json` (`k` kunci, `n` nama, `d` domain, `c` warna, `t` jenis, `m` regex pencocokan), lalu jalankan `node scripts/fetch-logos.mjs --only=kunci`. Logo diambil dari ikon resmi situs tiap merek dan tetap milik pemilik mereknya; dipakai hanya untuk identifikasi di aplikasi pribadi ini.

## Interaksi & animasi

- Perpindahan layar memakai View Transitions API: bergeser maju atau mundur sesuai urutan navigasi, dengan cadangan efek muncul berurutan di browser lama.
- Angka saldo dan statistik berjalan (count-up) dari nilai sebelumnya. Bar progres, ring hari gajian, grafik batang, dan garis tren dianimasikan.
- Indikator navigasi bawah bergeser mengikuti tab aktif. Posisi scroll tiap layar diingat.
- Sheet bisa ditutup dengan menggeser ke bawah. Sheet, chatbot, toast, dan layar PIN punya animasi masuk dan keluar.
- Getaran ringan (haptic) saat mengetuk tombol di perangkat yang mendukung.
- Semua animasi otomatis mati bila pengguna mengaktifkan "kurangi gerakan" di perangkatnya.

## Kemampuan Dexter

Dexter berjalan dalam dua mode. Jika `GEMINI_API_KEY` terpasang, pesan dipahami oleh Gemini dengan konteks lengkap: transaksi 45 hari terakhir, total per periode dan kategori, siklus lalu, budget, tagihan, tabungan, dan riwayat chat. Tanpa kunci, skill lokal di browser tetap menjawab.

- **Catat:** satu atau beberapa transaksi sekaligus ("Kopi 15rb dan parkir 5rb"), termasuk pemasukan dan tanggal "kemarin".
- **Analisis:** kategori terboros, total per periode/kategori (hari ini, kemarin, minggu ini/lalu, N hari terakhir, bulan ini/lalu, tahun ini), transaksi terbesar, rata-rata harian, perbandingan dengan siklus lalu, proyeksi sampai gajian, saldo, kapan gajian, rasio tabungan, riwayat.
- **Baca lampiran (butuh Gemini):** kirim foto/screenshot struk, nota belanja, bukti transfer, tagihan, mutasi rekening, atau PDF lewat tombol klip. Dexter membaca toko/penerima, tanggal, dan total, lalu menanyakan apakah dicatat sebagai pengeluaran atau pemasukan. Jenis dan nominal bisa dikoreksi di kartu sebelum disimpan. Foto dikompres di perangkat (maks. 1568px) sebelum dikirim; PDF maks. 3 MB.
- **Saran:** tips hemat berbasis data, jatah harian aman, dana darurat, alokasi tabungan.
- **Aksi (selalu dikonfirmasi lewat kartu, bisa diurungkan):** ubah budget, setor ke target tabungan, tandai tagihan lunas, hapus transaksi terakhir.
- **Shortcut chat:** Makan pagi/siang/sore/malam, Kopi, Transport, dll., plus deskripsi yang sering kamu pakai. Mengetuk shortcut mengisi kolom chat dengan nominal terakhir. Atur lewat chip **Atur shortcut**.

## Rumus kaya, aturan 5x & mesin peluang income

Prinsip dari Suli (pengusaha muda yang kaya karena sehat dan bijak mengatur uang) dijadikan otak Dexter:

- **Rumus kaya = naikkan income + naikkan savings rate.** Kartu **Rumus kaya** di Beranda menampilkan savings rate siklus ini (tabungan bersih ÷ penghasilan) dengan tangga target 10% → 20% → 30%+, pertumbuhan income dibanding siklus lalu, dan income tambahan di luar gaji.
- **Aturan 5x untuk barang keinginan:** boleh dibeli kalau uang yang benar-benar dimiliki (setelah tagihan, di luar dana darurat) minimal 5× harganya. Cek pembelian ("mau beli HP 3jt") menampilkan hasilnya (Lolos / Belum, kurang Rp…), dan Beranda menampilkan **batas beli keinginan** (uang ÷ 5).
- **Mesin peluang income:** isi **Profil → Profil penghasilan** (pekerjaan, keahlian, jam luang, modal, minat, kota, target). Saat ditanya "cari peluang tambah income", server mencari peluang nyata lewat web search (platform freelance, tarif pasaran, gaji pasaran, usaha modal kecil) lalu Dexter memberi 3 peluang terbaik dalam tabel, rencana 7 hari untuk peluang pertama, dan dampaknya ke savings rate. Skema cepat kaya (money game, investasi bodong, judi online, pinjol ilegal) selalu diperingatkan.
- **Pelatih melipatgandakan uang dengan bijak:** urutan dana darurat → lunasi utang berbunga tinggi → investasi bertahap sesuai jangka waktu (tanpa menyebut produk/saham tertentu), bunga majemuk dan aturan 72 dengan angka pengguna, serta program tantangan 30 hari.
- **Kerangka analis untuk keputusan besar** (diadaptasi dari skill finance alirezarezvani/claude-skills, yang aslinya untuk keuangan perusahaan): rasio cicilan ≤30% sehat / 30-40% waspada / >40% bahaya, tiga skenario (buruk -40%, normal, baik +20%), opportunity cost, skor 6 aspek /30 untuk usaha sampingan, dan format jawaban Rekomendasi → angka → asumsi → risiko → langkah berikut.

## Dexter Play: streak, level, tantangan & Wrapped

Supaya mencatat keuangan terasa seperti main, bukan kewajiban:

- **Streak & XP:** streak bertambah setiap hari kamu mencatat minimal satu transaksi (lupa sehari diselamatkan otomatis oleh freeze mingguan). XP didapat dari mencatat, menabung, tantangan, dan lencana. Level naik dari *Bocil Boros* sampai *Legenda Dexter*. Strip level ada di Beranda di bawah kartu saldo; ketuk untuk membuka **Pencapaian**. Semua ikon memakai Lucide, tanpa emoji.
- **Lencana:** 18 lencana, mis. Seminggu Full, Savings Rate 20%, Benteng 3 Bulan, Cuan Sampingan, Rem Darurat, Lolos Aturan 5x.
- **Tantangan:** No-Spend Day, No-Spend Weekend, Kopi Detox 7 Hari, No Checkout 7 Hari, Hiburan Gratisan, Bawa Bekal 5 Hari (maks. 2 sekaligus). Dexter memeriksa transaksimu otomatis dan menghitung uang yang terselamatkan.
- **Gaya Dexter:** Profil → Gaya Dexter: Bestie, Roast (sarkas lucu soal kebiasaan belanja, tetap ditutup saran nyata), atau Mentor. Tombol **Roast aku** ada di kartu Kata Dexter.
- **Mood belanja:** setelah transaksi dari chat tersimpan, pilih mood (Senang, Biasa, Kesal, Sedih, Merayakan). Dexter membaca pola belanja emosional.
- **Beli atau Bye:** wishlist ala swipe (Tabungan → Beli atau Bye). Kanan = masih mau, kiri = bye. Barang baru boleh dibeli setelah 3x tetap mau di hari berbeda, ditunda ≥3 hari, dan lolos aturan 5x. Uang yang tidak jadi dibelanjakan dihitung.
- **Dexter Wrapped** (gaya Spotify Wrapped: blok warna solid, tipografi raksasa, bentuk geometris): jumlah transaksi, uang masuk vs keluar, Top 5 kategori gaya hidup, tempat langganan dengan **logo merek asli** sebagai cover art, grafik jam rawan belanja 24 jam, savings rate, highlight lencana/tantangan/mood, dan **kepribadian uangmu** (mis. *The Kopi Connoisseur*). Ketuk kanan/kiri untuk maju/mundur, tahan untuk jeda. Slide terakhir berupa kartu ringkasan yang bisa **dibagikan ke IG Story/TikTok** (gambar 1080×1920 tanpa nominal rupiah). Pintu masuknya baris ringkas di Beranda (di bawah kartu saldo), Analitik, Pencapaian, atau ketik "wrapped" ke Dexter.
- **Sembunyikan saldo = balik kartu:** tombol mata di kartu memutar kartu debit ke sisi belakang (pita magnetik + kata penyemangat acak). Ketuk sisi belakang untuk melihat saldo lagi; nominal lain di aplikasi ikut disamarkan.

## Laporan PDF: rekap akhir

- **Tabungan bersih:** setoran dikurangi yang diambil dan belanja yang dibayar langsung dari rekening tabungan (mis. DP kos dari SeaBank). Dipakai di PDF, Excel, skor kondisi, dan jawaban Dexter.
- **Rekap akhir:** halaman terakhir PDF berisi kartu kesimpulan, kategori & transaksi terbesar, hari paling boros, belanja kecil, budget, perjalanan tabungan, pembanding siklus, dan langkah berikutnya. Dihitung dari transaksi, tanpa AI (`reportInsights`).
- Laporan siklus lampau memakai posisi tabungan di akhir siklus itu, bukan hari ini.

## Mode liburan: budget per pos, terpisah dari keuangan harian

Aktifkan lewat **Menu utama → Lainnya → Liburan**, **Profil → Mode liburan**, atau ketik "mode liburan" ke Dexter.

- **Simulasi liburan:** (Menu → Simulasi liburan, tombol di sheet Liburan, atau ketik “simulasi liburan ke Bali 4 hari 2 orang”) menghitung perkiraan biaya dari jumlah hari, orang, kamar, dan harga satuan, dengan perbandingan gaya Hemat/Sedang/Nyaman. Hasilnya dibandingkan dengan uang bebas + sisa gaji sampai tanggal berangkat: cukup atau kurang berapa, berapa yang perlu disisihkan tiap gajian, dan pilihan yang masih cukup. Tidak mencatat transaksi; hasilnya bisa dipakai sebagai budget mode liburan. Harga awal hanya perkiraan kasar.
- **Kalkulator budget:** isi budget per pos: Tiket & transport, Penginapan, Makan & minum, Jalan-jalan & wisata, Oleh-oleh, Lainnya. Total budget dan jatah harian (makan + jalan-jalan + lainnya ÷ jumlah hari) dihitung langsung. Bisa dalam Rupiah (dalam negeri) atau mata uang asing dengan kurs otomatis.
- **Batalkan:** untuk simulasi atau liburan yang tidak jadi. Transaksi tidak dihapus, hanya kembali ke budget bulanan & jatah harian. Liburan yang diakhiri sebelum tanggal berangkat otomatis dianggap batal, dan riwayat liburan bisa dihapus dari Atur liburan.
- **Tidak tercampur:** selama mode aktif, pengeluaran fleksibel (sejak mode diaktifkan, jadi tiket yang dibeli sebelum berangkat ikut terhitung, sampai tanggal pulang) masuk budget liburan. Pengeluaran itu tidak memotong budget bulanan, jatah makan, jatah harian, maupun analitik siklus. Sisa budget liburan disisihkan dari "aman dibelanjakan". Tagihan rutin di rumah tetap masuk keuangan biasa.
- **Beranda:** kartu liburan tampil di atas, berisi **jatah hari ini** (dihitung dari awal hari), sisa budget liburan, dan sisa tiap pos dengan bar. Pos yang lewat budget berwarna merah dan memunculkan peringatan sekali. Ada juga peringatan bila sisa budget liburan lebih besar dari uang siap pakai.
- **Pos dikenali otomatis** dari deskripsi ("tiket pesawat" → transport, "tiket masuk Tanah Lot" → jalan-jalan, "hotel" → penginapan, "oleh-oleh bakpia" → oleh-oleh, "nasi campur" → makan). Di form **Manual** bisa dipilih posnya, atau ditandai "Bukan pengeluaran liburan".
- Di daftar transaksi, transaksi liburan bertanda "Liburan Bali · Oleh-oleh". 
- **Lupa menekan Selesai:** setelah tanggal pulang lewat, sisa budget liburan otomatis kembali ke “aman dibelanjakan”, catatan baru masuk pengeluaran harian, dan kartu liburan mengajak menekan Selesai atau Perpanjang.
- **Selesai:** saat liburan diakhiri, semua pengeluarannya dicatat sebagai pengeluaran kategori **Liburan** di tanggal aslinya (tanpa transaksi baru, supaya saldo tidak terpotong dua kali). Di daftar transaksi tiap catatan berlabel “Liburan Bali”. Budget bulanan, jatah makan, dan jatah harian tidak ikut terpotong. Bisa diurungkan, dan menghapus liburan dari riwayat mengembalikan kategori semula.

## Fitur lanjutan: tema gelap, traveling, kekayaan bersih, simulator, langganan, quest & recap

- **Tema gelap:** Profil → Tampilan: Ikuti sistem (bawaan), Terang, atau Gelap. Pilihan disimpan per perangkat dan diterapkan sebelum halaman tampil, jadi tidak berkedip. Kartu debit, kartu Aman dibelanjakan (hitam biru), dan Wrapped tetap memakai warna aslinya.
- **Mode traveling:** Profil → Mode traveling (atau ketik "mode traveling"). Isi tujuan, mata uang (16 pilihan: JPY, SGD, MYR, THB, KRW, USD, EUR, dll.), kurs, budget perjalanan, dan tanggal. Kurs live diambil dari open.er-api.com (tanpa data pengguna); kalau gagal dipakai perkiraan, dan kurs bisa diisi manual sesuai money changer. Selama aktif:
  - Ketik "ramen 1200" atau "taksi 2.500 yen" ke Dexter: nominal dikonversi ke Rupiah dulu, lalu dicatat dengan nominal aslinya (tampil "¥ 1.200" di daftar transaksi). Angka dengan "rb/jt/Rp" tetap dibaca Rupiah; angka polos dianggap mata uang tujuan (bisa dimatikan).
  - Kartu perjalanan di Beranda: total belanja (Rupiah + mata uang asing), sisa budget, jatah per hari dalam mata uang tujuan, dan tombol **Catat ¥** untuk input manual.
  - Belanja perjalanan = pengeluaran fleksibel di rentang tanggal perjalanan (tagihan rutin di rumah tidak ikut). **Selesai** mengarsipkan ringkasan perjalanan.
- **Kekayaan bersih & aset:** dari Tabungan, Dompet & rekening, atau Profil. Tambah aset manual (emas, reksa dana, saham, obligasi/SBN, deposito, kripto, properti, kendaraan). Kekayaan bersih = uang + tabungan + piutang + aset − utang, dengan komposisi dan grafik riwayat bulanan (disimpan otomatis tiap bulan). Aset yang nilainya lebih dari 30 hari ditandai perlu diperbarui.
- **Simulator what-if** (Analitik, Profil, atau ketik "simulasi"): *Kalau hemat* (kategori + persen potongan → hemat per bulan/tahun, 5 tahun dengan ilustrasi 5%/tahun, savings rate baru, target tercapai berapa bulan lebih cepat), *Kalau naik income* (tambahan income + bagian yang ditabung), *Kalau beli* (harga, tunai/cicilan, bunga → cicilan per bulan, total bunga, rasio cicilan ≤30%, aturan 5x, harga dalam jam kerja). Hasil bisa dibahas dengan Dexter.
- **Deteksi langganan** (Analitik → Langganan, atau ketik "langganan"): Dexter mencari pembayaran berulang dengan nominal mirip (±15%) berjarak ±1 bulan (atau mingguan untuk layanan langganan), di luar tagihan rutin yang sudah ada. Tiap temuan bisa **Jadikan tagihan** (ikut disisihkan dari aman dibelanjakan dan diingatkan), **Mau berhenti?** (Dexter menilai worth it atau tidak), atau **Bukan langganan**. Langganan baru juga muncul di Notifikasi.
- **Quest harian:** 3 quest per hari di Beranda (satu soal mencatat, satu aksi seperti cek kondisi keuangan/simulator/Beli atau Bye/cocokkan saldo, dan satu yang dinilai besok pagi seperti belanja di bawah jatah atau sehari tanpa kopi). +15 XP per quest, bonus +30 XP bila ketiganya selesai, dan lencana **Quest Master** setelah 7 hari penuh.
- **Recap mingguan:** baris ringkas di Beranda (Minggu–Selasa) atau ketik "recap": total keluar vs minggu lalu, grafik per hari (hijau = tanpa jajan), kategori teratas, streak, quest, hari tanpa jajan, dan satu saran. Pelanggan push menerima **notifikasi recap tiap Minggu 19.00 WIB** (cron `0 12 * * 0`, bisa dimatikan di Profil → Notifikasi push). Isinya angka pasti dari ringkasan minggu yang disinkronkan aplikasi (bukan ditulis ulang Gemini); mengetuknya membuka recap di aplikasi.

## Fondasi keuangan: satu basis pengetahuan dari banyak podcast

Ilmu dari podcast keuangan digabung jadi **satu fondasi yang saling melengkapi** (bukan aliran yang bersaing), disusun per pilar di prompt `api/chat.js` (bagian FONDASI KEUANGAN DEXTER): pola pikir, arus kas & mencatat, prioritas & budget, bantalan finansial, utang, menumbuhkan uang, tujuan besar, serta keluarga & pasangan. Bila sumber membahas hal yang sama (mis. batas cicilan 30%, dana darurat 3×, jauhi pinjol/paylater), Dexter memakainya sebagai satu prinsip; urutan "lunasi utang konsumtif vs dana darurat" dirukunkan: cicilan konsumtif dilunasi lebih dulu, dana darurat boleh dicicil kecil selama arus kas masih ada ruang.

Sumber saat ini:
- **Prita Ghozie** (perencana keuangan ZAP Finance), podcast Raditya Dika "Biar Keuangan Beres" (2026).
- **Yodi** (certified financial planner & praktisi manajemen utang), podcast Suara Berkelas.
- **Suli** (rumus kaya & aturan 5x), yang sudah ada sebelumnya.

Di aplikasi:
- **Fondasi keuangan** (Profil, Peta jalan, atau ketik "belajar"/"fondasi"): 41 pelajaran singkat per pilar, masing-masing dengan sumbernya, tombol **Terapkan** ke fitur terkait, dan **Terapkan ke dataku** (Dexter menjelaskan pakai datamu). Ada **Pelajaran hari ini** di Beranda, progres baca, quest "Baca pelajaran hari ini" (hari ganjil), dan **Uji pemahamanku** bersama Dexter.
- **Kesehatan utang** (Profil atau ketik "kesehatan utang"), dari Yodi: daftar semua kewajiban (termasuk utang ke perorangan) dengan jenis produktif/konsumtif, rasio **semua cicilan ≤30%** dan **cicilan konsumtif ≤15%** penghasilan, serta **stress test 3 bulan tanpa penghasilan** terhadap dana darurat. Skor Kondisi keuangan (aspek Beban cicilan) ikut menilai batas 15% konsumtif.
- **Cek TAKAR** sebelum meminjam (ketik "takar"): Tujuan (produktif/konsumtif/darurat, sudah cari alternatif?), Arus kas (rasio baru 30%/15%), Kenali produk (bunga flat, admin, total biaya, izin OJK), Analisis risiko (stress test termasuk cicilan baru), lalu Review dengan vonis dan tombol diskusi ke Dexter.

### Dari Prita Ghozie

Diterapkan ke datamu (`pritaFramework` di konteks Gemini):

- **Tangga keuangan** di kartu Kondisi keuangan (ketuk untuk **Peta jalan keuangan**, atau ketik "tangga keuangan"): Surviving → Growing → Steady → Comfortable, dihitung dari konsistensi menabung 3 siklus terakhir, dana darurat (bulan pengeluaran), utang konsumtif (paylater/kartu kredit), dan aset investasi (Comfortable = aset ≥ 25× pengeluaran setahun). Tiap tangga punya fokusnya sendiri.
- **Urutan PR keuangan** (8 langkah, centang otomatis dari data): catat → piramida prioritas → lunasi cicilan konsumtif → dana darurat 3× → asuransi kesehatan (dari kantor / BPJS / swasta dengan premi ≤5% penghasilan) → investasi paralel → cash buffer ±US$2.000 di atas dana darurat → dana pensiun & pendidikan anak.
- **Living · Saving · Playing** dibanding patokan 50/30/20 versi Indonesia (50% living, 30% saving, 20% playing), plus porsi **pengeluaran tetap vs tidak tetap**: masalah keuangan biasanya ada di living yang tetap (cicilan, langganan), bukan di keinginan.
- **Piramida prioritas** (ketik "piramida"): must have, should have, could have, nice to have, dengan angka dari siklus lalu.
- **Metode budgeting** (Profil → Preferensi budget atau Peta jalan): Zero-based, 50/30/20 versi Indonesia, atau Detailed budgeting. Dexter menandai yang disarankan sesuai penghasilan dan tangga.
- **Kepribadian uang** (Profil → Kepribadian uang, atau ketik "kepribadian uang"): kuis 8 pertanyaan versi Dexter → Money Avoider / Vigilance / Status / Focus beserta subtipe (mis. compulsive saver, money hero in family), risiko, dan tips. Gemini menyesuaikan sarannya dengan tipemu. Bukan asesmen resmi.
- **Kalkulator rumah** (tab Rumah di simulator, atau ketik "kalkulator rumah"): harga rumah wajar = penghasilan setahun (13× dengan THR) × 5, cicilan KPR maks. 30%, sewa maks. 10–15%, DP 10–20%, dan cek rumah incaran (cicilan anuitas, porsi dari gaji, lama menabung DP), plus pertimbangan finansial, nonfinansial, dan kesiapan emosi.
- Gemini juga paham topik lain dari podcast: money dial yang tetap di dalam budget, belanja berbasis nilai, diversifikasi tanpa FOMO, kapan mencairkan aset yang naik, nikah & cara membagi penghasilan dengan pasangan, money hero/generasi sandwich & batasan, serta cash buffer.

## Liquid glass & ikon 3D

Tampilan dibuat **tenang** supaya nyaman di mata: latar polos, permukaan hampir padat (kontras teks terjaga), tanpa kilap/gradasi di tombol dan kartu, bayangan tipis. Sisa efek kaca hanya di header dan navigasi bawah (kapsul melayang). Pengaturannya di blok CSS `MODE TENANG` (paling akhir), yang meredam blok `LIQUID GLASS + IKON 3D` di atasnya lewat token `--glass*`.

**Ikon:** semua ikon di slot ikon (kategori transaksi, Menu utama, pengaturan, pemasukan/pengeluaran) memakai **satu warna brand** dengan efek timbul 3D (isi tipis warna yang sama + bayangan bertumpuk), tanpa kotak dan tanpa emoji. Warnanya diatur token `--i3*` (terang & gelap).

**Hierarki warna (supaya tidak bertabrakan):**
- **Navy:** semua aksi utama (tombol Catat, Pakai data saya, filter aktif).
- **Ikon:** satu warna brand di semua tempat.
- **Hijau/merah/kuning:** hanya untuk arti: pemasukan, pengeluaran/bahaya, peringatan.
- **Hitam biru (`--noir`):** latar kartu sorotan (Aman dibelanjakan, langkah hari ini, slide Wrapped). Aksennya biru muda (`--lime`, nama lama; warna kuning lime sudah tidak dipakai).
- **Latar ambient:** gradasi biru-ungu sangat tipis, hampir netral.

## Layar PIN dengan maskot

Saat kunci PIN aktif, layar PIN menampilkan maskot (`assets/mascot.jpg`). Maskot **menutup mata saat PIN diketik** dan **membuka mata lagi 0,8 detik setelah berhenti mengetik**, dengan gelembung ucapan ("Tenang, aku nggak ngintip."). Saat diam maskot sesekali berkedip, menggeleng kalau PIN salah, dan tersenyum melompat kecil saat PIN benar. Kelopak mata digambar SVG di atas foto (posisi mata di `MASCOT_EYES`, koordinat foto 1024×1024) dengan tepi lembut supaya menyatu dengan kulit. Animasi dimatikan bila "kurangi gerakan" aktif.

## Tampilan

- Saldo tampil sebagai **kartu debit** (hitam + cahaya biru, tekstur serbuk halus) berisi total saldo, pemilik, siap pakai, dan tabungan; pemasukan/pengeluaran dan tombol aksi ada di bawah kartu.
- Tidak ada lagi tombol melayang yang menutupi isi: di HP Dexter dibuka dari tombol tengah navigasi bawah, di desktop dari sidebar. Tombol + di Transaksi ada di header.
- Ketuk dua kali tidak lagi membuat halaman zoom (`touch-action: manipulation` + viewport `maximum-scale=1`).

## Dexter mengawasi & belajar dari datamu

- **Jatah harian:** begitu belanja fleksibel hari ini melewati jatah harian (dan sekali lagi saat 150%), Dexter memberi peringatan berisi tabel belanja hari ini dan langkah pengendalian. Email malam juga mengingatkan bila hari itu lewat jatah.
- **Kategori terboros:** selain angka, Dexter memberi strategi menyeimbangkan: batas per minggu sampai gajian, kebiasaan yang perlu diubah, dan tabel **geser budget** dari kategori yang masih longgar. Penyesuaian bisa diterapkan dengan satu tombol.
- **Rapor bulanan:** sejak memakai data sendiri, Dexter mengumpulkan data satu siklus gaji ("Dexter sedang belajar" di Analitik). Setiap awal siklus baru, rapor bulan lalu muncul di chat dan Analitik: realisasi vs budget, merek yang paling sering, pola akhir pekan vs hari kerja, dan **budget realistis** yang bisa diterapkan.
- **Cek sebelum membeli:** tanya "mau beli jam tangan 500rb" atau "boleh liburan 3jt?". Dexter memberi vonis (Aman / Pikir dulu / Jangan dulu), tabel dampak ke uang aman dan jatah harian, lalu rem psikologis: aturan tunda 72 jam, harga dalam jam kerja, biaya per pemakaian, dampak ke target tabungan. Bisa ditunda ke **Daftar keinginan** (Dexter menanyakan lagi 3 hari kemudian) atau dijadikan target tabungan.
- **Jawaban rapi:** angka disajikan dalam tabel. Jawaban Gemini memakai markdown ringan (tabel, daftar, tebal, miring, kode) yang ditampilkan aman di chat. Renderer toleran terhadap tabel yang kurang rapi (tanpa `|` di tepi, jumlah kolom tidak sama, tabel satu baris) dan daftar bernomor yang dipisah baris kosong. Kolom angka rata kanan, kolom teks boleh turun baris, dan tabel 4 kolom dibuat lebih padat supaya muat di layar HP.
- **Model yang menjawab terlihat:** di bawah tiap jawaban tertulis modelnya, mis. "Gemini 3 Flash". Jawaban yang terpotong karena terlalu panjang diberi pesan yang jelas, tidak lagi diam-diam jatuh ke mode lokal.
- **Kolom chat:** teks panjang turun ke baris baru dan kolom memanjang ke bawah (maks. ±5 baris, lalu bisa di-scroll). Enter = kirim, Shift+Enter = baris baru. Maksimal 800 karakter.

## Gaji berbeda untuk satu bulan

Kalau gaji bulan ini tidak penuh (mis. baru kerja dua minggu), atur di **Profil → Gaji** atau kartu Gaji di Profil: isi *gaji standar* (mis. Rp6.000.000) dan *gaji yang diterima siklus ini* (mis. Rp3.000.000). Bisa juga lewat chat: "gaji bulan ini cuma 3 juta".

- Dana bebas, rencana tabungan, cek pembelian, nudge, dan jawaban Gemini memakai gaji siklus ini.
- Transaksi gaji yang sudah tercatat ikut disesuaikan tanpa mengubah saldo rekening.
- Bila budget + tabungan melebihi gaji bulan ini, Dexter menyiapkan **rencana mode hemat** berdasarkan uang yang benar-benar ada sampai gajian.
- Mulai gajian berikutnya otomatis kembali ke gaji standar.

## Mencatat transaksi lama tanpa memotong saldo

Kalau saldo yang kamu isi sudah memperhitungkan pengeluaran kemarin, catat saja dengan kalimat seperti *"catat pengeluaran tanggal 28 makan siang 35rb tanpa mengurangi saldo"* atau *"kopi 20rb kemarin, saldo sudah dikurangi"*.

- Transaksi tetap masuk hitungan budget, analitik, dan rapor, tapi saldo akun tidak dipotong lagi (label "tanpa potong saldo").
- Transaksi bertanggal sebelum kamu mulai memakai data sendiri otomatis dianggap sudah termasuk di saldo.
- Dexter paham tanggal: "kemarin", "kemarin lusa", "3 hari lalu", "tanggal 28", "tgl 15 nov", "28 November".
- Kartu pratinjau Dexter bisa diedit penuh sebelum disimpan: nominal, jenis, kategori, deskripsi, akun, tanggal, dan centang *Kurangi saldo*.
- Transaksi yang sudah tersimpan bisa diubah di detail transaksi (nominal, deskripsi, kategori, tanggal, akun, potong saldo atau tidak). Formulir tambah manual juga punya centang yang sama.

## Dexter menjawab apa saja

- Saat Gemini terhubung, semua pertanyaan (keuangan, rencana liburan/belanja, pengetahuan umum) dijawab Gemini. Jawaban instan lokal hanya untuk perintah singkat yang pasti (mis. "saldo", "kapan gajian", "kopi 15rb", cek pembelian).
- Pertanyaan dan pengandaian ("mau pesan makan 15rb aman gak", "tanggal 5 ke Kota Tua bisa gak") tidak pernah dicatat sebagai transaksi; angka setelah "tanggal" dibaca sebagai tanggal.
- Ubah tagihan lewat chat: "sewa kos ubah ke tanggal 28" atau "tagihan internet jadi 350rb".
- `GEMINI_MODEL` yang salah ketik atau tidak dikenal diabaikan dan Dexter memakai model bawaan (`gemini-flash-latest`). Cek di `/api/health` (`modelEnvIgnored: true` berarti nilainya salah). Kalau Gemini gagal, chat menampilkan penyebabnya.

## Edit tabungan

Ketuk ikon pensil di kartu target pada layar Tabungan untuk mengubah nama, alasan, jumlah terkumpul, jumlah target, setoran per bulan, tanggal target, dan akun penyimpanan, atau menghapus target. Mengubah jumlah terkumpul hanya mengoreksi catatan target, saldo akun tidak berubah.

## Pelatih tabungan & pesan motivasi

- **Dana bebas** = gaji − semua budget − setoran tabungan rutin.
- Saat membuat target baru, Dexter langsung menghitung kelayakannya, lalu menyiapkan **rencana**: berapa setor per bulan, dari mana uangnya (dana bebas, potong budget kategori yang rata-rata belanjanya di bawah budget), kapan tercapai, dan prinsip menabung (bayar diri sendiri dulu di hari gajian, akun terpisah, sisihkan THR/bonus). Rencana bisa diterapkan dengan satu tombol, dan bisa diurungkan.
- Tombol **Rencana** di setiap kartu target, atau tanya Dexter "gimana cara nabung buat …".
- Kartu **Kata Dexter** di Beranda digeser ke samping (satu pesan per kartu, yang paling mendesak di depan, maksimal 8), berisi pesan motivasi yang realistis dari data: budget jebol, target yang tertinggal (dengan alasan yang kamu tulis, mis. "Katanya mau tampil kece…"), atau dana bebas yang habis ("kerja lebih keras, nanti sisihkan extra").

## Notifikasi push (pantun & motivasi)

Dexter bisa menyapa lewat push notification di iPhone/Android, berisi pantun atau motivasi unik yang ditulis Gemini sesuai kondisi keuanganmu (jatah harian, sisa aman, target tabungan). Kalau Gemini tidak tersedia, Dexter memakai koleksi pantun bawaan.

- Jadwal: 09.00, 12.00, 15.00, 18.00, 21.00 WIB; pilih jamnya di **Profil → Notifikasi push**. Paket gratis Vercel menjalankan tiap jadwal sekali sehari dengan selisih hingga ±59 menit.
- Di iPhone (iOS 16.4+), Dexter harus dibuka dari ikon di Layar Utama agar notifikasi bisa diaktifkan.

Pemasangan:
1. Buat kunci VAPID: `npx web-push generate-vapid-keys`.
2. Isi `VAPID_PUBLIC_KEY` dan `VAPID_PRIVATE_KEY` di Vercel (opsional `VAPID_SUBJECT`, mis. `mailto:emailkamu@gmail.com`; default memakai URL aplikasi).
3. Pastikan Upstash Redis terpasang, lalu redeploy.
4. Di aplikasi: Profil → Notifikasi push → **Aktifkan notifikasi** → izinkan → **Kirim uji**.

## Dexter punya wewenang atas fitur aplikasi

Dexter tidak hanya menyarankan, tapi bisa langsung menyiapkan perubahan di aplikasi. Setiap perubahan muncul sebagai kartu yang harus dikonfirmasi dan bisa diurungkan. Kalau ada beberapa usulan sekaligus (mis. menyesuaikan budget Hiburan dan Kopi), tombol **Simpan semua** menyimpan semuanya sekaligus, dan **Urungkan semua** di notifikasinya membatalkan semuanya.

- **Budget:** ubah budget beberapa kategori sekaligus.
- **Rencana tabungan:** ubah setoran per bulan dan bulan target sebuah target.
- **Pengaturan aplikasi:** sisa jatah makan ke uang bebas, ambang peringatan budget (50–100%), peringatan budget, pengingat tagihan, konfirmasi sebelum mencatat, sembunyikan saldo saat dibuka.

### Sisa jatah makan ke uang bebas

Aktifkan di **Profil → Sisa jatah makan ke uang bebas**, atau minta ke Dexter ("kalau ada sisa jatah makan, alihkan ke uang bebas"). Jatah makan harian = budget Makanan ÷ jumlah hari siklus (mis. Rp1.500.000 ÷ 30 = Rp50.000) dan **tetap sama setiap hari**:
- Sisa jatah hari yang sudah lewat otomatis menjadi uang bebas.
- Makan di atas jatah (hari ini atau kemarin) dibayar dari uang bebas lebih dulu, bukan memotong jatah makan besok.
- Belanja kategori lain hanya mengurangi uang bebas, tidak pernah jatah makan.
- Jatah makan baru ikut turun bila total uang aman memang tidak cukup (uang bebas sudah habis).

Perbaikan algoritma: dulu uang bebas dipatok minimal sebesar total sisa makan yang pernah dipindah. Begitu uang bebas itu dibelanjakan, kekurangannya diambil dari jatah makan, sehingga jatah makan makin hari makin berkurang. Sekarang jatah makan dihitung sebagai pot untuk sisa hari (jatah per hari × hari tersisa) dan uang bebas = aman dibelanjakan − pot itu. Bila pengaturan ini mati, sisa budget Makanan berpindah ke hari-hari berikutnya (rollover biasa). Jatah harian selalu dihitung dari posisi awal hari, jadi tidak mengecil setelah kamu makan hari itu.

Kabar sisa makan otomatis, tanpa perlu diminta:
- **Beranda:** kartu "Aman dibelanjakan" menulis "Sisa makan kemarin Rp… masuk uang bebas · total Rp… siklus ini" (atau "tidak ada sisa jatah" bila kemarin makan di atas jatah), dan "+Rp… sisa makan" di bawah uang bebas.
- **Push pagi (09.00):** satu baris "🍽 Sisa jatah makan kemarin Rp… sudah masuk uang bebas (total Rp… siklus ini)". Aplikasi mengirim jatah harian dan makan hari ini ke server; kalau pagi itu aplikasi belum dibuka, server menghitung sisa kemarin dari data sinkronan terakhir. Kabar dilewati bila datanya lebih lama dari kemarin atau siklus baru dimulai. Angka ditambahkan apa adanya, tidak ditulis ulang oleh Gemini.
- **Dexter (chat)** juga tahu jumlah sisa makan kemarin dan total yang sudah dipindah.

## Riset harga barang (web search)

Saat kamu bertanya harga atau merencanakan membeli barang tanpa menyebut harga ("harga iPhone 16 berapa?", "kalau mau beli iPhone 16, rencana nabungnya gimana?"), Dexter lebih dulu mencari harga terbaru di Indonesia lewat **Google Search (grounding Gemini)** (toko resmi seperti Apple ID, iBox, Digimap, Erafone, official store), lalu menjawab dengan harga per varian, rencana menabung (beberapa opsi waktu), dan kartu **Buat target tabungan** yang setoran per bulannya dihitung otomatis. Sumber dan tanggal pengecekan disebut di akhir jawaban.

- Angka di nama barang ("16" pada iPhone 16, "256GB") tidak lagi dibaca sebagai harga. Angka tanpa satuan di bawah 500 diabaikan sebagai nominal.
- Riset harga berjalan di `api/chat.js` (`lookupPrice`) sebagai panggilan terpisah dengan tool `google_search` (lokasi Indonesia), karena hasil pencarian dan sumbernya diambil terpisah dari output JSON terstruktur.
- **Catatan:** grounding Google Search punya batas kuota harian di tier gratis. Kalau gagal, Dexter tetap menjawab dengan perkiraan dan menyebutnya perkiraan.
- **Biaya:** web search ±$10 per 1.000 pencarian (1–3 pencarian per pertanyaan) ditambah token biasa.

## Utang & piutang

Catat lewat **Beranda → Dompet & rekening → Utang / piutang**, atau lewat chat. Utang tampil sebagai akun bersaldo minus (sisa utang), piutang sebagai akun bersaldo plus. Keduanya masuk **kekayaan bersih**, tapi tidak masuk uang siap pakai. Pencatatannya berbasis kas, jadi tidak ada pengeluaran yang terhitung dua kali:

| Jenis | Contoh chat | Dicatat sebagai |
|---|---|---|
| Paylater / kartu kredit | "beli sepatu 500rb pakai kredivo", "bayar kredivo 300rb" | Belanja menambah utang (belum jadi pengeluaran); pembayaran = pengeluaran **Cicilan** dan sisa utang berkurang |
| Pinjaman uang | "pinjam ke budi 500rb", "bayar utang ke budi 200rb" | Uang pinjaman masuk dan pelunasan = pindah dana (bukan pemasukan/pengeluaran) |
| Piutang | "pinjamin andi 200rb", "andi balikin 100rb" | Pindah dana; uangnya tetap milikmu sampai dikembalikan |

- Isi **cicilan per bulan** dan **tanggal jatuh tempo** supaya otomatis jadi tagihan rutin (masuk "aman dibelanjakan" dan pengingat). Isi **bunga per bulan** supaya Dexter bisa menghitung perkiraan lunas dan total bunga.
- Mentor menyarankan melunasi utang berbunga tertinggi lebih dulu (avalanche); aspek "Beban cicilan" di skor kesehatan ikut menilai bunga tinggi.
- Merek paylater tersedia: Kredivo, Akulaku, SPayLater, GoPayLater, Atome, Home Credit, Indodana, Kartu kredit.

## Bawa sisa budget ke siklus berikut (rollover)

Aktifkan di **Profil → Bawa sisa budget ke siklus berikut** (atau minta ke Dexter). Sisa budget kategori fleksibel siklus lalu ditambahkan ke budget siklus ini (mis. Makanan sisa Rp300.000 → budget Makanan siklus ini Rp1.800.000). Kategori tetap (kos, tagihan, keluarga) tidak dibawa. Budget dasarmu tidak berubah; layar Budget menulis "Termasuk sisa siklus lalu Rp…".

## Riwayat budget & skor per siklus

Budget yang berlaku di tiap siklus kini disimpan, jadi laporan dan rapor siklus lalu memakai budget saat itu, bukan budget sekarang. Skor kondisi keuangan terakhir tiap siklus juga disimpan. Lihat di **Analitik → Riwayat per siklus**.

## Ritual hari gajian

Dalam 3 hari pertama setelah gajian, Dexter otomatis menyiapkan satu set kartu di chat: gaji masuk, setoran tabungan rutin (bayar diri sendiri dulu), tagihan yang jatuh tempo 7 hari ke depan, dan kiriman keluarga. Cek nominalnya, lalu **Simpan semua**. Muncul sekali per siklus; bisa dipanggil lagi dengan mengetik "ritual gajian".

## Cocokkan saldo mingguan

**Beranda → Dompet & rekening → Cocokkan saldo** (atau ketik "cocokkan saldo"). Isi saldo asli dari aplikasi bank/e-wallet; selisihnya bisa dicatat sebagai transaksi yang lupa dicatat (masuk budget & laporan) atau sebagai koreksi saldo. Dexter mengingatkan di Notifikasi bila sudah 7 hari tidak dicocokkan.

## Impor mutasi rekening

Kirim PDF e-statement, screenshot mutasi, atau **CSV** dari internet banking lewat tombol klip di chat. Dexter mencatat sampai 40 transaksi sekaligus: perpindahan ke akunmu sendiri jadi pindah dana/setoran tabungan, dan transaksi yang sudah tercatat (tanggal & nominal sama) otomatis dilewati dan disebutkan. Simpan semuanya dengan **Simpan semua**.

## Sinkron & cadangan otomatis (terenkripsi)

**Profil → Sinkron & cadangan otomatis**, isi **kode sinkron** (minimal 10 karakter). Setiap perubahan dienkripsi di perangkat (AES-GCM, kunci dari kode sinkron lewat PBKDF2) lalu dicadangkan ke Upstash Redis lewat `/api/vault`; server hanya menyimpan teks acak. Di laptop/HP lain, buka Dexter dan isi kode yang sama untuk memakai data yang sama.

- Perubahan dari perangkat lain ditarik otomatis saat Dexter dibuka. Kalau dua perangkat sama-sama punya perubahan, Dexter menanyakan versi mana yang dipakai (versi lain disimpan sebagai cadangan darurat di perangkat). Penyimpanan di server atomik, jadi dua perangkat yang menyimpan bersamaan tidak saling menimpa diam-diam.
- **Hapus cadangan server** berlaku untuk semua perangkat: perangkat lain yang masih tersambung mematikan sinkronnya sendiri, bukan mengunggah ulang.
- ID penyimpanan diturunkan dari kunci hasil PBKDF2, bukan langsung dari kode sinkron. Cadangan lama pindah otomatis ke ID baru saat sinkron berikutnya.
- Pratinjau foto lampiran chat hanya disimpan di perangkat (20 terakhir), tidak ikut dicadangkan, supaya cadangan tidak melewati batas server.
- Foto profil, PIN, notifikasi push, dan kode akses tetap khusus per perangkat.
- **Kode sinkron tidak bisa dipulihkan.** Simpan di password manager.
- Butuh Upstash Redis (sama dengan email/push). Batas data terenkripsi ±900 KB (data dikompres dulu).

## Perencana & mentor keuangan

Dexter menjawab tiga pertanyaan inti dari data, bukan sekadar saldo rekening. Hasilnya tampil di kartu **Kondisi keuangan** di Beranda (ketuk **Rincian**), di bagian "Kondisi keuangan" laporan PDF, dan di chat ("kondisi keuanganku sehat?", "uangku sebenarnya berapa?", "jadi mentorku").

1. **Uang yang benar-benar kumiliki** = total semua akun − tagihan sebelum gajian. Akun bersaldo minus dihitung sebagai utang; paylater/kartu kredit/pinjaman sebaiknya dicatat sebagai tagihan rutin kategori Cicilan.
2. **Aman dibelanjakan** = siap pakai − tagihan sebelum gajian − **setoran tabungan rutin yang belum dilakukan** siklus ini, dibatasi sisa budget pengeluaran. Dexter juga menunjukkan berapa jadinya kalau setoran ditunda.
3. **Sehat menurut rencanaku** = skor 0–100 dari enam aspek: rencana realistis (gaji ≥ budget + tabungan), disiplin budget (belanja fleksibel vs jatah sampai hari ini, kategori terlampaui, belanja tanpa budget), tabungan sesuai rencana, dana darurat (bulan pengeluaran, minimal 3), kewajiban tertutup, dan beban cicilan (≤30% gaji). Status: Sehat ≥80, Cukup sehat ≥60, Perlu perhatian ≥40, Waspada.

Dari aspek terlemah, Dexter menyusun maksimal tiga **prioritas**. Tombol **Tanya mentor Dexter** meneruskan kondisi lengkap ke Gemini, yang menimbang pilihan (beli/tunda, nabung vs lunasi utang, pakai dana darurat, alokasi bonus) dengan urutan prioritas: kebutuhan & tagihan → dana darurat 1 bulan → utang berbunga tinggi → dana darurat 3–6 bulan → target lain → keinginan. Budget yang kamu tetapkan dianggap keputusanmu: Dexter tidak memaksakan penghematan dan tidak mengubah budget tanpa persetujuan.

## Aman dibelanjakan: jatah makan vs uang bebas

Kartu "Aman dibelanjakan" di Beranda dipisah menjadi **jatah makan** (sisa budget Makanan sampai gajian, beserta jatah per hari dan belanja makan hari ini) dan **uang bebas** (sisanya, untuk kebutuhan lain). Dexter juga memakai pemisahan ini saat menjawab soal jatah dan cek pembelian.

## Kategori

Selain Makanan, Kopi, Transportasi, Hunian, Utilitas, Belanja, Hiburan, Keluarga, dan Kesehatan, tersedia: **Kebutuhan rumah, Perawatan diri, Pendidikan, Olahraga, Liburan, Sosial & donasi, Cicilan & utang, Biaya & pajak, Peliharaan**. "Lainnya" hanya untuk yang benar-benar tidak cocok.

- Kategori baru mulai dengan budget 0 (= belum diatur). Pengeluarannya tetap tercatat dan mengurangi "aman dibelanjakan", dengan status **Belum dianggarkan** (bukan jebol, bukan "aman"). Atur budgetnya di layar Budget.
- Persentase budget dihitung tanpa galat pembulatan (Rp502.500 dari Rp500.000 = 100,5%, bukan 100%).
- Transaksi "Lainnya" lama dirapikan otomatis sekali ke kategori yang cocok.

## Pengingat email harian

- **Pagi 07.00 WIB:** tagihan yang jatuh tempo dalam 2 hari dan budget yang mencapai ambang peringatan.
- **Malam 20.00 WIB:** pengingat bila hari itu belum ada transaksi yang dicatat.
- Keduanya menyertakan satu pesan **Kata Dexter** dan tombol untuk membuka aplikasi. Setiap jenis email bisa dimatikan di Profil → Email pengingat.

1. **Resend:** daftar di [resend.com](https://resend.com) memakai email yang akan menerima pengingat, buat API key, lalu isi `RESEND_API_KEY` di Vercel. Tanpa domain sendiri, Resend hanya bisa mengirim ke email pemilik akun Resend.
2. **Upstash Redis:** buka Vercel → project → **Storage** → **Create Database** → **Upstash (Redis)**, lalu hubungkan ke project. Environment variable-nya terisi otomatis.
3. **CRON_SECRET:** isi dengan teks acak yang panjang (disarankan).
4. **Redeploy**, lalu di aplikasi buka **Profil → Email pengingat**, isi email, centang **Kirim pengingat harian**, klik **Simpan**, lalu **Kirim email uji**.

Server hanya menyimpan ringkasan tagihan dan budget. Rincian transaksi tidak pernah dikirim ke server.

## Ekspor laporan PDF & Excel

**Analitik → ikon unduh** (atau Profil). Pilih periode siklus, lalu:

- **PDF** (jsPDF, dimuat saat dibutuhkan): header dengan logo Dexter, kartu angka utama berikon, **ringkasan visual** (donat pengeluaran per kategori + grafik belanja harian dengan garis jatah), arus kas, kondisi keuangan dengan bar skor, posisi saldo per akun dengan **logo bank/e-wallet asli** dan cek rekonsiliasi, budget per kategori dengan **ikon kategori, bar terpakai, dan label status berwarna**, tagihan, tabungan dengan bar progres, serta rincian transaksi berikon. Tabel kecil tidak dipotong ke dua halaman dan judul bagian tidak tertinggal sendirian. Ikon memakai Lucide yang sama dengan aplikasi; gambar yang sama ditanam sekali sehingga file tetap kecil (±0,5 MB).
- **Excel (.xlsx)** (ExcelJS, dimuat saat dibutuhkan): sheet Ringkasan, Transaksi siklus, Semua transaksi, Budget, Akun, Tabungan, dan Tagihan. Setiap sheet berupa tabel Excel asli (filter & sort di header, baris belang, header terkunci), format Rupiah/persen/tanggal yang benar, baris total otomatis (SUBTOTAL), warna status, dan data bar untuk persen. Di iPhone muncul lembar bagikan untuk disimpan ke File atau dibuka di Excel/Numbers.

## Cadangan data

Data hanya tersimpan di perangkat (localStorage aplikasi). Buat cadangan berkala lewat **Profil → Cadangkan data**: file `.json` bisa disimpan ke Files/iCloud/Drive lewat menu bagikan. **Profil → Pulihkan dari cadangan** memeriksa file, menampilkan ringkasannya, lalu mengganti data (versi sebelumnya disimpan sebagai cadangan darurat). Dexter mengingatkan di Notifikasi bila cadangan terakhir lebih dari 14 hari.

Bila Dexter terbuka di dua tab/jendela, perubahan di satu jendela langsung dimuat di jendela lain, dan jendela yang datanya basi tidak akan menimpa data terbaru.

## Tagihan & transaksi

- Pengeluaran yang cocok dengan tagihan rutin siklus ini (kategori sama, dan nama mirip atau nominal ±10%, mis. "token listrik 101rb" untuk "Token listrik PLN") otomatis menandai tagihan itu lunas, jadi tidak dihitung dua kali di "aman dibelanjakan". Menghapus/mengurungkan transaksinya membuka lagi tagihannya.
- Kartu pratinjau memperingatkan transaksi yang sama persis dengan yang sudah ada, dan nominal yang tidak wajar (salah ketik nol).
- "Kopi 1,5k" dibaca Rp1.500 (koma desimal tidak lagi memecah pesan).
- Mematikan "Konfirmasi sebelum mencatat" hanya berlaku untuk mencatat transaksi; hapus, ubah budget, dan tagihan selalu minta konfirmasi.
- Usulan Gemini yang tidak bisa dijalankan tidak hilang diam-diam: chat menampilkan alasannya.
- Tagihan yang lewat jatuh tempo tapi belum dibayar tampil "telat N hari" (sampai 20 hari) dan tetap disisihkan dari "aman dibelanjakan", bukan langsung pindah ke bulan depan.
- Nominal "Rp50.000,00", "1jt500", "1jt5", "5 juta 500 ribu", dan "2jt 300rb" dibaca dengan benar.
- Nama goal, tagihan, dan akun dicocokkan dengan skor ("Cicilan HP" tidak tertukar dengan "Cicilan Motor", "Kartu Kredit BCA" tidak tertukar dengan "BCA").

## Foto profil & kunci PIN

- **Foto profil:** ketuk avatar di **Profil**, pilih foto, lalu atur di editor potong: geser posisi, zoom (slider, cubit dua jari, scroll), dan putar 90°, dengan pratinjau ukuran header, profil, dan layar PIN. Posisi bisa diatur ulang kapan saja lewat **Atur posisi foto**. Foto disimpan di perangkat ini saja.
- **Kunci PIN:** buka **Profil → Keamanan → Kunci aplikasi dengan PIN** dan buat PIN 4 sampai 6 angka. PIN diminta setiap kali tab atau aplikasi dibuka ulang setelah ditutup, dan setelah 5 menit berada di latar belakang. Salah 5 kali akan dijeda 30 detik.
- PIN disimpan sebagai hash SHA-256 dengan salt di perangkat. Ini kunci layar lokal, bukan akun server. Jika PIN lupa, satu-satunya jalan adalah menghapus data di perangkat tersebut.

## Kalau Dexter belum bisa membaca gambar

1. Pastikan header chat bertuliskan **Online · didukung Gemini**. Jika "Mode lokal", `GEMINI_API_KEY` belum terbaca; redeploy setelah mengisinya.
2. Fungsi `api/chat.js` diberi waktu maksimal 60 detik (`vercel.json`), karena membaca foto lebih lama dari pesan teks.
3. Jika tetap gagal, chat kini menampilkan penyebabnya (mis. kode error dari server). Kirimkan pesan itu untuk ditelusuri, atau cek Vercel → Logs untuk `/api/chat`.

## Catatan

- **Tanggal & data contoh.** Aplikasi selalu memakai tanggal hari ini di perangkat, dan otomatis berganti saat lewat tengah malam. Data contoh digeser relatif ke hari ini agar selalu tampil di tengah siklus gaji. Untuk memakai data sendiri, ketuk **Pakai data saya** di Beranda, buka **Profil → Mulai dengan data saya**, atau ketik "reset" ke Dexter.
- **Penyimpanan data.** Data utama ada di localStorage perangkat. Di iPhone, Dexter dari ikon Layar Utama dan Safari punya data yang terpisah. Aktifkan **Sinkron & cadangan otomatis** supaya data terenkripsi tercadang ke server dan bisa dipakai di perangkat lain, atau pakai **Cadangkan data** (file) secara manual.
- **Biaya.** Pesan chat memanggil Gemini dengan `maxOutputTokens` 12000 (lampiran 16000). Pantau penggunaan dan kuotanya di aistudio.google.com.
