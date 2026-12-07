# Panduan uji lintas perangkat (manual)

Tes otomatis di repo ini menjalankan SQL dan UI terhadap **PostgreSQL lokal** (lihat `tests/TEST_RESULTS.md`). Tes otomatis itu
**tidak** menyentuh proyek Supabase kalian, Realtime, kamera, atau HP sungguhan. Panduan ini untuk membuktikan skenario A–J di
lingkungan nyata. **Jangan menulis PASS untuk skenario yang belum benar-benar dijalankan di sini.**

## Persiapan

1. Supabase sudah disiapkan (`docs/SUPABASE-SETUP.md`, langkah 1–5) dan website sudah ter-deploy ke GitHub Pages dengan dua variabel
   Supabase. Bar atas website **tidak** boleh menampilkan *Local demo mode*.
2. Perangkat: **Laptop** (Chrome/Edge), **HP 1** (kamera, browser apa saja), **HP 2** atau jendela *incognito* sebagai perangkat lain.
3. Saat demo, buka toolkit bersama (`update public.demo_settings set toolkit_open = true;`), lalu buka
   **Satu shared demo QR** (`capstone-shared-demo-seat-qr.png`) pada layar kedua atau cetak. Mode ini tidak memverifikasi identitas fisik kursi; untuk verifikasi sebenarnya, rancangan laporan tetap memerlukan QR per kursi.
4. Jika jam asli di luar jam buka (malam/akhir pekan WIB), di Demo Toolkit klik **Jump to next weekday 12:30 WIB** (berlaku untuk semua perangkat).
5. Di Demo Toolkit klik **Run simulated verification walk** supaya status fixture segar (< 20 menit).

Catat hasil tiap langkah di tabel paling bawah (tanggal, perangkat, browser, hasil, screenshot).

## Skenario

**A – Booking di laptop, buka di HP lewat handoff, check-in dengan QR kursi**
1. Laptop: pilih *Demo Student A* → **Find a Seat** → `ML-IND-017` → **Reserve this seat**. Catat Booking ID.
2. Laptop: di kartu ungu **Booking handoff** klik **Show handoff QR**.
3. HP 1: scan QR ungu dengan kamera → halaman *Open a booking on this device* → **Open booking on this device**.
   Harapan: *Booking opened here*, status masih **HELD** (handoff bukan check-in).
4. HP 1: scan label QR kursi `ML-IND-017` → **Confirm check-in at this seat** → *Check-in accepted*.
5. Laptop: dalam beberapa detik (Live sync) atau ≤ 15 detik (polling) banner berubah menjadi *In session at ML-IND-017*.

**B – Semua di HP**: HP 2 → Demo Student B → reserve `ML-PC-03` → scan label `ML-PC-03` → diterima; sesi maksimal 3 jam.

**C – Reserve bersamaan**: laptop dan HP 2 (sesi berbeda) membuka `ML-IND-018`, hitung mundur bersama, tekan **Reserve** bersamaan.
Harapan: tepat satu *HELD*; yang lain *SEAT_ALREADY_HELD* (atau tombol berubah menjadi tidak tersedia setelah sinkron).

**D – HP tanpa handoff**: HP 2 (sesi lain, tanpa scan handoff) scan label kursi milik booking A.
Harapan: *Check-in refused*, kode `WRONG_USER`; **My Booking** di HP 2 tidak menampilkan booking A.

**E – Kursi salah**: dengan booking HELD di `ML-IND-017`, scan label `ML-IND-018`. Harapan: `WRONG_SEAT`, booking tetap HELD.

**F – Kedaluwarsa**: buat booking lalu jangan check-in. Tunggu 15 menit (atau, dengan toolkit terbuka, **+15 min** lalu **+1 min**).
Harapan: status **EXPIRED** di semua perangkat, scan label ditolak (`GRACE_EXPIRED`), kursi **UNKNOWN** (bukan AVAILABLE).

**G – Checkout**: dari HP 1 **My Session → Check out**. Laptop ikut berubah; kursi menjadi **UNKNOWN** (*Checked out – awaiting verification*).

**H – Laporan masalah**: **Report a Problem** pada kursi → *Pending Staff Verification*; perangkat lain melihat kursi UNKNOWN dan
tidak bisa me-reserve kursi itu.

**I – Handoff dipakai ulang / kedaluwarsa**: (1) Scan QR handoff yang sudah dipakai dengan HP 2 → `HANDOFF_CONSUMED`.
(2) Tampilkan QR handoff baru, tunggu > 5 menit, scan → `HANDOFF_EXPIRED`.

**J – Refresh**: di HP 1 dan laptop tekan refresh / tutup-buka tab. Booking dan sesi yang sama muncul kembali dari server.

## Batas keamanan handoff (wajib disebut saat presentasi)

- QR handoff membuktikan **kepemilikan kode**, bukan identitas. Siapa pun yang memindainya **pertama kali** dalam 5 menit mendapat akses
  ke booking tersebut (lihat, check-in di kursi itu, checkout). Tampilkan hanya ke HP sendiri.
- Perangkat pembuat booking bisa menghapus perangkat tertaut (**Remove device**) dan setiap kode baru membatalkan kode lama.
- Perangkat tertaut tidak bisa membuat kode handoff baru. Maksimal 3 perangkat tertaut per booking.
- Sesi anonim hilang jika data browser dihapus; booking tetap ada di database tetapi tidak bisa dibuka lagi dari perangkat itu.
- Label QR kursi yang difoto masih bisa dipakai oleh pemegang booking dari jauh (risiko sisa, report Section 6.5.1).

## Lembar hasil

| Skenario | Tanggal & jam | Perangkat / browser | Hasil yang terlihat | PASS / FAIL | Bukti (screenshot) |
|---|---|---|---|---|---|
| A | | | | | |
| B | | | | | |
| C | | | | | |
| D | | | | | |
| E | | | | | |
| F | | | | | |
| G | | | | | |
| H | | | | | |
| I | | | | | |
| J | | | | | |
