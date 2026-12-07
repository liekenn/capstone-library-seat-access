# Panduan instalasi dan deploy ke GitHub Pages

Panduan ini untuk anggota Group 3. Semua perintah dijalankan di terminal, di dalam folder proyek `capstone-library-seat-access`.

## 1. Persiapan

1. Pasang **Node.js versi 20 atau lebih baru** (disarankan versi 22 LTS) dari https://nodejs.org. Cek dengan `node -v`.
2. Pasang **Git** dan pastikan kamu punya akun GitHub.
3. Ekstrak ZIP proyek, lalu buka terminal di folder hasil ekstrak.

## 2. Menjalankan di komputer sendiri

```bash
npm install
npm run dev
```

Buka alamat yang muncul, biasanya `http://localhost:5173/capstone-library-seat-access/`.

Perintah lain:

| Perintah | Fungsi |
|---|---|
| `npm run lint` | Mengecek kualitas kode (ESLint) |
| `npm test` | Menjalankan tes otomatis (tes database ikut jalan bila `TEST_DATABASE_URL` diisi) |
| `npm run test:report` | Menjalankan tes lalu memperbarui `tests/TEST_RESULTS.md` dari hasil nyata |
| `npm run build` | Membuat versi produksi di folder `dist/` |
| `npm run preview` | Melihat hasil build di `http://localhost:4173/capstone-library-seat-access/` |

Catatan kamera: scan QR dengan kamera hanya jalan di halaman HTTPS atau `localhost`. Untuk tes dari HP, pakai versi GitHub Pages.

## 3. Upload ke GitHub

1. Di GitHub, buat repository baru bernama **`capstone-library-seat-access`** (boleh public atau private, tetapi GitHub Pages untuk repo private butuh akun berbayar).
   Jangan centang “Add a README”, karena README sudah ada.
2. Di terminal:

```bash
git init
git add .
git commit -m "Initial commit: QR seat reservation prototype"
git branch -M main
git remote add origin https://github.com/USERNAME-KAMU/capstone-library-seat-access.git
git push -u origin main
```

Ganti `USERNAME-KAMU` dengan username GitHub kamu. Folder `node_modules` dan `dist` tidak ikut di-upload karena sudah ada di `.gitignore`.

## 4. Mengaktifkan GitHub Pages

1. Buka repository di GitHub → **Settings** → **Pages**.
2. Di bagian **Build and deployment**, pilih **Source: GitHub Actions**.
3. Buka tab **Actions**. Workflow **Deploy to GitHub Pages** akan berjalan otomatis setiap ada push ke `main`
   (atau klik **Run workflow** untuk menjalankannya manual). Workflow ini menjalankan lint, tes, lalu build.
4. Setelah centang hijau, website bisa dibuka di `https://USERNAME-KAMU.github.io/capstone-library-seat-access/`.

Untuk mode **lintas perangkat** (laptop ↔ HP), tambahkan dua *repository variables* `VITE_SUPABASE_URL` dan
`VITE_SUPABASE_PUBLISHABLE_KEY` sesuai `docs/SUPABASE-SETUP.md`, lalu jalankan ulang workflow. Tanpa itu, website tampil dalam
*Local demo mode* (data hanya di satu browser).

Kalau nama repository berbeda, base path otomatis mengikuti nama repo di workflow. Untuk build manual dengan nama lain:
`VITE_BASE=/nama-repo/ npm run build`.

## 5. Cara demo di depan dosen

1. Klik **Demo session** di kanan atas, pilih **Demo Student A**.
2. Jika perpustakaan sedang tutup menurut jam demo (malam atau akhir pekan), buka **Demo Toolkit** (link di footer) dan klik
   **Jump to next weekday 12:30 WIB**.
3. **Find a Seat** → pilih *With PC* → klik kursi hijau, misalnya `ML-PC-03` → **Reserve this seat**. Booking ID muncul.
4. **Check In** → tab **Demo scan** → pilih `ML-PC-04` dulu (ditolak: kursi salah), lalu `ML-PC-03` (diterima).
5. Di Demo Toolkit, majukan jam (+60 menit beberapa kali) untuk menunjukkan reminder 30/15/5 menit dan banner yang tidak bisa ditutup.
6. **My Session** → **Check out**. Kursi menjadi UNKNOWN, bukan AVAILABLE.
7. Tunjukkan **Report a Problem** dan status **Pending Staff Verification**.
8. Di Demo Toolkit klik **Run all** untuk menjalankan skenario T01–T17 yang bisa dieksekusi.

Untuk tes scan kamera: tampilkan file **`capstone-shared-demo-seat-qr.png`** dari paket patch pada layar laptop atau cetak, kemudian scan melalui kamera HP. QR demo ini satu untuk seluruh kategori Phase 1, bukan verifikasi lokasi kursi seperti dalam desain akhir.
Dengan Supabase tersambung, ikuti `docs/CROSS-DEVICE-TESTING.md` (booking di laptop → QR handoff ungu → HP → scan QR kursi).

## 6. Sebelum dipublikasikan secara luas

- Foto beranda diambil dari website resmi perpustakaan. **Izin publikasi ulang belum dikonfirmasi.** Mencantumkan sumber saja tidak sama
  dengan izin. Minta izin tertulis, atau ganti file di `public/images/` (nama file tetap sama) sebelum website dibagikan ke publik.
- Website ini prototipe akademik. Jangan menyebutnya layanan resmi universitas atau perpustakaan.
