# TKTDW ADVENTURE — Internal Management & POS Rental Outdoor

Aplikasi web **Internal Back-Office & Point of Sale (POS)** untuk operasional **TKTDW ADVENTURE** (*Rental Outdoor • Go & Fun*, Semawung, Sedayu, Muntilan, Magelang, Jawa Tengah 56412). Dirancang **Mobile-First & PWA (iPhone/Safari ready, nama ikon: `TKTDW`)** dengan pengecekan stok anti double-booking.

---

## Fitur Utama

1. **Dashboard Operasional**
   - Kartu status harian: Jadwal Ambil Hari Ini, Jadwal Kembali Hari Ini, dan **Terlambat Kembali (Overdue)** dengan highlight merah.
   - Ringkasan omzet hari ini & bulan berjalan serta kondisi stok (Ready / Disewa / Maintenance).
2. **Manajemen Inventaris Dinamis & Paket Bundling**
   - **Kategori Dinamis**: Admin dapat menambah atau mengelola kategori baru kapan saja.
   - **Sub-Kategori / Jenis (Opsional)** & **Merk (Opsional)**: Contoh `Tenda` → `Kap. 2 Orang` / `Kap. 4 Orang` / `Kap. 6 Orang` dengan merk berbeda (`Tendaki`, `Naturehike`, `Eiger`, `Consina`), tetap bisa dibiarkan kosong untuk alat umum seperti matras.
   - Pelacakan stok fisik: `Ready`, `Sedang Disewa`, dan `Maintenance/Cuci/Rusak`.
3. **Kasir (POS) Hitungan 36 Jam & Anti Double-Booking**
   - **Aturan Tarif 36 Jam (1,5 Hari)**:
     - 1 Periode pertama (36 jam) = **100% tarif dasar**
     - Setiap kelipatan 36 jam berikutnya = **+50% tarif dasar** (`72 jam = 150%`, `108 jam = 200%`, dst.)
     - Tersedia kontrol pengali fleksibel + kolom catatan untuk toleransi jam.
   - Row-level locking (`SELECT ... FOR UPDATE`) di MySQL/TiDB Cloud untuk mencegah bentrok jadwal.
   - Auto-fill penyewa by WA + banner peringatan otomatis untuk pelanggan `SERING_TELAT` / `BLACKLIST`.
4. **Nota Resmi TKTDW ADVENTURE & 1-Click WA Receipt**
   - Tampilan struk rapi dengan logo & kop resmi TKTDW ADVENTURE (siap print/PDF atau screenshot iPhone) serta tombol **Kirim Nota ke WA**.
5. **Proses Pengembalian (Check-in) & Kalkulator Denda**
   - Checklist kelengkapan item, status kondisi, pindah otomatis unit rusak/kotor ke `Maintenance`, dan kalkulator denda fleksibel.

---

## Panduan Setup & Deployment (Vercel + TiDB Cloud Serverless)

1. Salin `.env.example` menjadi `.env`, isi `DATABASE_URL` (MySQL TiDB Cloud Serverless dengan `?sslaccept=strict`) dan `AUTH_SECRET`.
2. Jalankan migrasi & seed awal:
   ```bash
   npm install
   npx prisma db push
   npm run db:seed
   ```
3. Akun default hasil seed: `admin` / `admin123` dan `kasir` / `kasir123`.
4. Deploy ke Vercel dengan Environment Variables yang sama, lalu buka dari Safari iPhone → **Share → Add to Home Screen** (`TKTDW`).
