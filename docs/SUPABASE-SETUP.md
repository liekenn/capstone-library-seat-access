# Panduan menyiapkan Supabase (untuk pemula)

Panduan ini membuat **database bersama** supaya booking bisa dibuka di laptop dan HP sekaligus (scan QR lintas perangkat).
Tanpa langkah ini, website tetap jalan tetapi dalam **mode demo lokal** (data hanya di satu browser, ada label merah di atas halaman).

Waktu yang dibutuhkan: sekitar 15–20 menit. Tidak perlu memasang apa pun di komputer selain yang sudah ada di `PANDUAN-DEPLOY.md`.

> Nama menu di dashboard Supabase kadang berubah sedikit. Kalau tidak menemukan nama yang persis, cari menu dengan arti yang sama.

---

## Langkah 1 – Buat akun dan proyek Supabase

1. Buka https://supabase.com → **Start your project** → daftar (bisa pakai akun GitHub).
2. Klik **New project**.
   - **Name:** misalnya `akl-seat-access-demo`.
   - **Database password:** buat password yang kuat dan **simpan sendiri**. Password ini **tidak pernah** dimasukkan ke website, ke `.env`, atau ke GitHub.
   - **Region:** pilih yang terdekat, misalnya *Southeast Asia (Singapore)*.
3. Tunggu sampai proyek selesai dibuat (1–2 menit).

## Langkah 2 – Jalankan SQL (tabel, aturan keamanan, fungsi, data awal)

1. Di menu kiri, buka **SQL Editor** → **New query**.
2. Buka file **`supabase/setup-all.sql`** dari proyek ini dengan editor teks, salin **seluruh isinya**, tempel ke SQL Editor.
3. Klik **Run**. Harus muncul pesan *Success*. Kalau ada error, jangan jalankan sebagian lagi: kirim pesan errornya ke tim, lalu
   lihat bagian *Mengulang dari awal* di bawah.
4. Cek hasilnya: jalankan query berikut di query baru.

   ```sql
   select (select count(*) from public.seats) as seats,
          (select count(*) from public.seats where phase = 'PHASE_1') as phase1,
          (select sum(hold_cap) from public.areas where phase = 'PHASE_1') as total_cap;
   ```

   Hasil yang benar: `seats = 199`, `phase1 = 84`, `total_cap = 42`.

`setup-all.sql` adalah gabungan 4 file di `supabase/migrations/` (skema + RLS, fungsi server, data awal, realtime). Pengguna Supabase CLI
bisa memakai folder migrations itu langsung (`supabase db push`).

## Langkah 3 – Aktifkan login anonim (sesi demo tanpa NIM)

1. Menu kiri **Authentication** → **Sign In / Providers** (atau **Providers**).
2. Nyalakan **Allow anonymous sign-ins** → **Save**.

Setiap browser/HP otomatis mendapat sesi anonim sendiri. Tidak ada NIM, email, password, atau SSO kampus.
Supabase menyarankan batas laju (rate limit) atau CAPTCHA untuk login anonim di situs publik; batas bawaan biasanya sudah cukup untuk demo.
Lihat **Authentication → Rate Limits** bila perlu.

## Langkah 4 – Pastikan Realtime aktif

SQL di langkah 2 sudah mendaftarkan tabel ke publication `supabase_realtime`. Untuk mengecek: **Database → Publications →
supabase_realtime** harus berisi `seat_status`, `bookings`, `booking_access`, `incidents`, `demo_settings`.
Kalau Realtime tidak tersambung (misalnya jaringan kampus memblokir websocket), website tetap sinkron lewat **polling setiap 15 detik**
dan saat tab dibuka kembali. Indikator di bar atas menunjukkan *Live sync* atau *Sync every 15 s*.

## Langkah 5 – Ambil 2 nilai koneksi (yang boleh publik)

Yang dibutuhkan website **hanya dua nilai ini**:

| Nama variabel | Ambil dari | Contoh bentuk |
|---|---|---|
| `VITE_SUPABASE_URL` | **Project Settings → Data API** (atau **API**) → *Project URL* | `https://abcdefghijkl.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | **Project Settings → API Keys** → *Publishable key* | `sb_publishable_...` |

**Jangan pernah** memakai *secret key* (`sb_secret_...`), *service_role key* lama, atau password database. Website menolak menyambung
bila diberi secret key, dan workflow GitHub gagal bila menemukan `sb_secret_` di hasil build. Kalau proyekmu hanya menampilkan
kunci lama, pakai **anon (public) key** sebagai pengganti publishable key.

### Untuk menjalankan di komputer sendiri

Salin `.env.example` menjadi `.env.local`, isi dua nilai di atas, lalu:

```bash
npm install
npm run dev
```

Bar atas tidak lagi menampilkan *Local demo mode*; indikatornya menjadi *Live sync* atau *Sync every 15 s*.

### Untuk GitHub Pages

Repository → **Settings → Secrets and variables → Actions → tab Variables → New repository variable**:

- `VITE_SUPABASE_URL` = Project URL
- `VITE_SUPABASE_PUBLISHABLE_KEY` = publishable key

Lalu jalankan ulang workflow (**Actions → Deploy to GitHub Pages → Run workflow**). Dua nilai ini memang ikut masuk ke JavaScript
website (itu normal untuk kunci publishable); keamanan datanya dijaga oleh RLS dan fungsi di database.

## Langkah 6 – (Opsional) Buka Demo Toolkit bersama saat demo

Kontrol yang memengaruhi **semua perangkat** – geser jam demo, kalender, simulasi gangguan, reset data, dan pencetak label QR kursi –
**ditutup secara bawaan** supaya pengunjung situs publik tidak bisa mengubah data bersama. Buka hanya saat demo terawasi:

```sql
update public.demo_settings set toolkit_open = true;   -- buka
update public.demo_settings set toolkit_open = false;  -- tutup lagi setelah demo
```

Selama terbuka, siapa pun yang membuka situs bisa mengubah jam/reset dan melihat token label kursi (artinya bisa check-in tanpa berada
di kursi). Tutup kembali setelah mencetak label dan selesai demo.

*Simulated verification walk* tetap bisa dipakai kapan saja oleh sesi demo mana pun: tombol ini hanya memperbarui cap waktu data
fixture simulasi (status lebih dari 20 menit otomatis menjadi UNKNOWN) dan **tidak pernah** menyelesaikan laporan, kedaluwarsa, atau checkout.

### Mencetak label QR kursi

Demo simplifikasi: gunakan satu file gambar **`capstone-shared-demo-seat-qr.png`** terpisah dan jalankan migration `20261207000500_shared_demo_qr.sql`. Halaman printable QR labels telah dihapus dari website; satu QR tidak memverifikasi lokasi kursi fisik.

Cara B (tanpa membuka toolkit): jalankan di SQL Editor lalu buat QR dari kolom `url` (ganti alamat situsmu):

```sql
select seat_id, 'https://USERNAME.github.io/capstone-library-seat-access/#/c/' || token as url
from private.seat_tokens order by seat_id;
```

Token kursi dibuat acak oleh database dan **tidak bisa ditebak dari kode website**. Label lama dari versi lokal (token berawalan `q`)
tidak berlaku di mode online.

## Langkah 7 – (Opsional) Proses kedaluwarsa walau tidak ada yang membuka website

Tanpa langkah ini pun, kedaluwarsa dan reset jam tutup tetap diproses setiap kali ada perangkat yang membuka website (setiap aksi dan
setiap polling memanggil `process_due()`). Kalau ingin diproses tiap menit di server: aktifkan ekstensi **pg_cron**
(**Database → Extensions**) lalu jalankan `supabase/optional/pg_cron_process_due.sql`.

---

## Mengulang dari awal (reset total)

`setup-all.sql` hanya untuk proyek **kosong**. Cara paling bersih untuk mengulang adalah membuat proyek Supabase baru.
Untuk sekadar mengosongkan booking demo, buka toolkit lalu klik **Reset all demo data**, atau jalankan `select public.reset_demo();`
sebagai sesi demo saat toolkit terbuka.

## Apa yang dijaga oleh database (ringkas)

- Semua perubahan (reserve, check-in, checkout, report, handoff) lewat fungsi `SECURITY DEFINER` dengan row lock; browser **tidak bisa**
  menulis tabel langsung (RLS + `revoke`).
- Unique index: maksimal satu booking aktif per kursi dan per sesi. Trigger menolak transisi status booking yang tidak sah.
- Cap hold per area 20/3/7/12 dicek di dalam transaksi yang mengunci baris area.
- Token QR kursi dan token handoff disimpan di schema `private` (tidak terekspos API). Token handoff hanya disimpan sebagai hash SHA-256,
  berlaku 5 menit, sekali pakai, dan kode baru membatalkan kode lama.
- Kedaluwarsa, checkout, pembatalan, dan laporan **tidak pernah** membuat kursi AVAILABLE; kursi menjadi UNKNOWN sampai diverifikasi.
- Ini tetap **backend demo akademik**: belum ditinjau IT kampus, belum diuji beban, dan sesi anonim bukan autentikasi universitas.
