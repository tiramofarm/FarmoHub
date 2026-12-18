# FARMO HUB — Integrated Mushroom Management System (`v1.0.0`)

**FARMO HUB** adalah platform manajemen bisnis budidaya jamur terintegrasi berbasis multi-tenant (**Bahasa Indonesia**, mata uang **Rupiah / IDR**, zona waktu **Asia/Jakarta**) yang dirancang berjalan secara permanen pada **Firebase Spark Plan Only** tanpa Cloud Functions dan tanpa ketergantungan Firebase Storage.

---

## Arsitektur Utama

- **Frontend & Backend:** Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS v4 (`Plus Jakarta Sans` + `JetBrains Mono` dengan `tabular-nums`, Light/Dark/System theme).
- **Database & Autentikasi:** Firebase Authentication (Google Sign-In) + Cloud Firestore (**Spark Plan Only**, single database dengan isolasi multi-tenant melalui `tenantId`).
- **Penyimpanan File:** Google Drive API individual per tenant (OAuth 2.0, token refresh terenkripsi **AES-256-GCM** di server, 8 subfolder otomatis di bawah `FARMO HUB/`).
- **Target Hosting:** GitHub → **Vercel** (utama, `vercel.json`) atau **Netlify** (alternatif, `netlify.toml`).

---

## Modul Fungsional (`v1.0.0`)

1. **Platform Owner Command Center (`/platform`)**: Persetujuan & manajemen siklus hidup tenant eksternal, katalog paket langganan, monitoring kuota harian Firestore Spark (`60% / 75% / 85% / 95%`), monitor error tersanitasi, dan pengaturan platform global.
2. **Dashboard Analitik & Pencarian Global**: KPI lintas modul, grafik pendapatan vs pengeluaran, produktivitas panen per kumbung, notifikasi operasional, dan pencarian global terisolasi per workspace.
3. **RBAC, Anggota & Audit Log**: 7 role sistem bawaan (`Tenant Super Admin`, `Admin`, `Finance`, `Pengelola`, `Investor`, `Pekerja`, `Anggota`) + Custom Role granular (9 aksi x 15 modul), row-level data scope (`own_investor`, `own_tasks`), dan *immutable append-only* Audit Trail.
4. **Keuangan & Akuntansi Berpasangan**: 16 akun Chart of Accounts budidaya jamur, jurnal umum seimbang (`totalDebit === totalCredit`), kas/bank, piutang/utang & pelunasan, aset tetap & penyusutan garis lurus, serta laporan real-time (Neraca Saldo, Laba Rugi, Neraca, Arus Kas) dengan ekspor PDF & Excel.
5. **Manajemen Investor**: Pendaftaran investor (validasi batas total kepemilikan $\le 100\%$), setoran/penarikan modal, dan distribusi bagi hasil terjurnal otomatis.
6. **Produksi & Budidaya Jamur**: Kumbung & validasi kapasitas baglog, siklus batch (`persiapan` → `selesai`), log monitoring suhu/kelembapan, panen harian, gagal baglog, dan kalkulasi HPP/kg.
7. **Inventaris & Gudang**: SKU unik, valuasi harga rata-rata tertimbang, mutasi masuk/keluar/penyesuaian/stok opname, perlindungan anti-stok negatif, dan notifikasi stok rendah.
8. **Pembelian & Penjualan + Generator Invoice**: Pemasok, Purchase Order (`PO-YYYY-xxxx`), pelanggan, Invoice Penjualan (`INV-YYYY-xxxx`) dengan nomor atomik & kunci idempotensi, pratinjau dokumen, cetak, serta unduh **PDF**, **PNG**, dan **Excel**.
9. **SDM & Pekerja**: Data karyawan, penugasan kerja, absensi harian, dan payroll bulanan terjurnal otomatis ke beban gaji.
10. **Google Drive per Tenant & Backup/Restore**: OAuth 2.0 mandiri tiap tenant, unggah dokumen ke 8 kategori folder, Backup penuh/parsial bertanda tangan **SHA-256**, **Staged Restore 5 tahap** dengan snapshot pra-restore otomatis, serta endpoint backup terjadwal (`/api/cron/scheduled-backup`).
11. **Impor Excel/CSV, Pengaturan Workspace & Reset Berlapis**: Impor data tervalidasi (pratinjau + deteksi duplikat), profil usaha & prefix dokumen, serta reset data operasional dengan konfirmasi berlapis dan backup pengaman otomatis.

---

## Menjalankan & Memverifikasi Secara Lokal

1. Salin template variabel lingkungan (jangan pernah commit `.env.local` ke GitHub):
   ```bash
   cp .env.example .env.local
   ```
2. Pasang dependensi dan jalankan server pengembangan:
   ```bash
   npm install
   npm run dev
   ```
3. Jalankan rangkaian verifikasi penuh sebelum push ke GitHub:
   ```bash
   npm test
   npm run lint
   npm run lint:rules
   npm run build
   ```

---

## Dokumentasi Lengkap

- [Panduan Deployment (Firebase Spark, Vercel, Netlify, Google Drive OAuth)](./docs/DEPLOYMENT.md)
- [Arsitektur Teknis & Alur Data](./docs/ARCHITECTURE.md)
- [Spesifikasi Keamanan & Isolasi Multi-Tenant](./docs/SECURITY.md)
- [Panduan Pengguna per Peran](./docs/USER_GUIDE.md)
- [Catatan Rilis & Versi](./CHANGELOG.md)
