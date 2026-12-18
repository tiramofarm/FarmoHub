# Changelog — FARMO HUB

Seluruh perubahan penting pada proyek **FARMO HUB (Integrated Mushroom Management System)** dicatat secara kronologis mengikuti standar **Semantic Versioning (`MAJOR.MINOR.PATCH`)**.

---

## [1.0.0] — 2026-12-18 (Phase 3 hingga Phase 8 — Full Production Release)

### Fitur Baru (Phase 3 — RBAC & Audit)
- **Manajemen Anggota & Custom Role Granular**: Undang anggota via email Google (aktivasi otomatis saat login pertama), editor matriks 9 aksi x 15 modul, pembuatan & penghapusan custom role, proteksi *anti-privilege escalation*, proteksi *last super admin*, serta *filterable immutable Audit Trail*.

### Fitur Baru (Phase 4 — Modul Operasional Bisnis Inti)
- **Keuangan & Akuntansi Berpasangan**: Auto-seed Chart of Accounts budidaya jamur, Kas Masuk/Keluar, Jurnal Umum wajib seimbang (`Total Debit == Total Kredit`) dengan idempotensi, Hutang & Piutang (*AR/AP*) + pelunasan, Aset Tetap CAPEX & Penyusutan Garis Lurus bulanan, serta laporan **Laba Rugi**, **Neraca**, **Arus Kas**, dan **Neraca Saldo** (ekspor PDF & Excel).
- **Investor & Modal**: Validasi batas maksimal kepemilikan 100%, setoran/penarikan/bagi hasil terhubung ke jurnal, dan pembatasan baris `own_investor`.
- **Produksi & Budidaya Jamur**: Kumbung & utilisasi kapasitas rak/baglog, siklus batch produksi (persiapan → panen → selesai), monitoring suhu/kelembapan, hasil panen kg, baglog gagal, persentase keberhasilan, dan perhitungan HPP per kg.
- **Inventaris & Gudang**: Master SKU, valuasi rata-rata tertimbang, mutasi masuk/keluar/opname, proteksi anti-stok negatif, notifikasi stok rendah otomatis, dan ekspor Excel.
- **Pembelian & Penjualan**: Supplier, Purchase Order (`PO-YYYY-xxxx`), Pelanggan, dan Invoice Penjualan (`INV-YYYY-xxxx`) dengan counter atomik per tenant, idempotensi, sinkronisasi stok & jurnal.
- **HR & Pekerja**: Data pekerja, penugasan harian, absensi, penggajian otomatis ke beban gaji, dan pembatasan baris `own_tasks`.

### Fitur Baru (Phase 5 — Google Drive Individual & Generator Dokumen)
- **Google Drive OAuth 2.0 per Tenant**: Enkripsi refresh token **AES-256-GCM** server-only, state CSRF bertanda tangan HMAC-SHA256, pembuatan otomatis folder `FARMO HUB/` + 8 subfolder, pemantauan kapasitas Drive, penanganan token dicabut/kuota penuh, dan unggah dokumen terisolasi per tenant.
- **Generator Invoice & Dokumen**: Pratinjau invoice bermerek usaha tenant, unduh **PNG resolusi tinggi**, **PDF siap cetak**, **Excel (.xlsx)**, cetak langsung (*Print*), dan simpan langsung ke folder `FARMO HUB/Invoices` di Google Drive tenant.

### Fitur Baru (Phase 6 — Backup, Staged Restore, & Notifikasi)
- **Backup Penuh & Parsial**: Paket JSON ber-manifest lengkap dengan checksum **SHA-256**, pengecualian otomatis token OAuth/rahasia, unduh lokal, dan unggah opsional ke Drive.
- **Staged Restore 5 Tahap**: Validasi format, verifikasi SHA-256, validasi ketat kecocokan `tenantId`, pratinjau dampak per koleksi, snapshot pra-restore otomatis, dan *batched commit* aman (`<= 380` ops/batch).
- **Scheduled Backup Spark-Compatible & Notification Center**: Endpoint `/api/cron/scheduled-backup` (`CRON_SECRET`) terhubung ke Vercel Cron (`vercel.json`) / Netlify / GitHub Actions tanpa Firebase Cloud Functions, plus Pusat Notifikasi workspace.

### Fitur Baru (Phase 7 & 8 — Analitik, Impor, Pengaturan, & Hardening)
- **Dashboard Dinamis & Analitik**: Grafik tren Pendapatan vs Beban bulanan, grafik produktivitas panen per kumbung, pencarian global lintas modul, peringatan stok rendah.
- **Impor Massal Tervalidasi & Pengaturan Workspace**: Unduh template `.xlsx`, validasi baris pra-impor, profil usaha & format nomor invoice, serta Reset Data Operasional berlapis konfirmasi dengan snapshot pengaman otomatis.
- **Hardening Final**: Penguncian penuh subkoleksi operasional di `firestore.rules` (semua akses melalui verifikasi server Admin SDK), audit ESLint rules, build & type-check lulus tanpa error.

---

## [0.2.0] — 2026-12-18 (Phase 2 — Security & Platform)

### Fitur Baru
- **Platform Command Center Lengkap (`/platform`)**: Navigasi 5 seksi terstruktur (*Ringkasan & Tenant*, *Registrasi*, *Paket Langganan*, *Monitor Error*, dan *Pengaturan Global*) dengan pencarian & filter status tenant, serta atribusi penggunaan kuota Firestore per tenant (*Top Tenant Spark*).
- **Inspeksi Metadata Tenant & Riwayat Langganan**: Modal detail tenant untuk melihat metadata bisnis, jumlah pengguna terdaftar, status privasi Google Drive (tanpa menampilkan isi Drive tenant), mengedit paket/tanggal kedaluwarsa, melihat riwayat langganan (`tenantSubscriptions`), dan audit log terbaru.
- **Penghapusan Tenant Berlapis Konfirmasi**: Proteksi permanen terhadap `tiramo-farm`, konfirmasi ketik ulang `tenantId` persis, pembersihan keanggotaan & subkoleksi tenant tanpa menghapus akun Firebase Auth global pengguna, serta pencatatan otomatis ke audit log `tiramo-farm`.
- **Manajemen Paket Langganan (`subscriptionPlans`)**: CRUD penuh paket langganan oleh Platform Owner dan katalog publik aktif (`/api/plans`) yang langsung digunakan oleh formulir registrasi tenant (`/register`).
- **Monitoring Error Sistem (`systemErrors`)**: Pencatatan otomatis error server tak terduga dengan penyensoran token sensitif (*redaction*), filter status (*Open* / *Resolved*), dan tombol *Tandai Selesai* / *Buka Kembali*.
- **Pengaturan Global Platform**: Kendali aktivasi/penutupan pendaftaran tenant eksternal (`allowExternalRegistrations`), pengumuman pemeliharaan global (*maintenance banner*), kontak bantuan, dan durasi uji coba bawaan.
- **Multi-Workspace Switcher & Gerbang Langganan**: Pemilih workspace langsung di sidebar bagi pengguna yang tergabung di lebih dari satu tenant, serta layar khusus saat masa aktif workspace berakhir atau ditangguhkan dengan jaminan bahwa seluruh data bisnis tetap aman dan tidak dihapus.

### Migrasi Database
- Penambahan koleksi global `subscriptionPlans`, `tenantSubscriptions` (*append-only*), dan `systemErrors`, serta properti opsional pengaturan global pada `platformSettings/global`.
- Sinkronisasi aturan keamanan pada `firestore.rules`, `firebase-blueprint.json`, dan `security_spec.md`.

### Risiko & Catatan
- Fitur manajemen pengguna per tenant, matriks izin RBAC interaktif, dan custom role editor dijadwalkan pada **Phase 3 — RBAC**.

---

## [0.1.0] — 2026-12-18 (Phase 1 — Foundation)

### Fitur Baru
- **Next.js App Router & Clean Architecture**: Fondasi modular terpisah antara `app/` (Pages & API Route Handlers), `components/`, `features/`, `services/`, `repositories/`, `middleware/`, `schemas/`, `types/`, dan `lib/`.
- **Sistem Desain FARMO HUB (60-30-10)**: Implementasi palet `#6D9773` / `#0C3B2E` / `#BB8A52`, tipografi `Plus Jakarta Sans` + `JetBrains Mono` (`tabular-nums`), responsif Mobile/Tablet/Desktop, serta dukungan **Light Mode**, **Dark Mode**, dan **Default Device** tersimpan per akun.
- **Firebase Authentication (Google Sign-In) & Verifikasi Token Server**: Alur login/logout Google terintegrasi dengan verifikasi Firebase ID Token melalui Firebase Admin SDK di server.
- **Atomic First Admin Bootstrap**: Transaksi Firestore atomik satu kali yang dikunci khusus untuk `tiramofarm@gmail.com` guna membentuk **Platform Owner**, workspace privat **`tiramo-farm` (Tiramo Farm)**, 7 role RBAC bawaan, pengaturan awal, dan audit log pertama.
- **Fondasi Platform Owner Command Center (`/platform`)**: Persetujuan/penolakan registrasi tenant eksternal, aktivasi/penangguhan/perpanjangan masa aktif, serta **Monitoring Kuota Firebase Spark Only** dengan ambang 60%, 75%, 85%, dan 95%.
- **Fondasi Workspace Terisolasi (`/workspace`) & Registrasi Tenant (`/register`)**: Verifikasi keanggotaan tenant di server, penegakan masa aktif, tampilan matriks izin aktif, dan preview audit trail *append-only*.
- **Hardened Firestore Security Rules & Blueprint**: Penulisan `firebase-blueprint.json`, `security_spec.md`, `firestore.rules` teraudit ESLint, dan `firestore.rules.test.ts`.
- **Konfigurasi Deployment Multi-Host**: Penyiapan `.env.example`, `vercel.json`, `netlify.toml`, `docs/ARCHITECTURE.md`, dan `docs/DEPLOYMENT.md`.

### Migrasi Database
- Inisialisasi koleksi awal: `platformSettings`, `users`, `tenants`, `tenantMemberships`, `tenantRegistrations`, `quotaDailyCounters`, serta subkoleksi `tenants/{tenantId}/roles`, `activityLogs`, dan `settings`.

### Risiko & Catatan
- Fitur operasional bisnis inti (Keuangan, Investor, Produksi, Inventaris, Pembelian, Penjualan, HR, Google Drive OAuth, Invoice PNG/PDF, Backup & Restore) dijadwalkan bertahap pada Phase 2 hingga Phase 8 sesuai roadmap.
- Proyek memerlukan konfigurasi variabel environment Firebase pribadi (`.env.local` / Vercel / Netlify) sebelum digunakan pada database produksi.
