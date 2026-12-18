# Panduan Pengguna FARMO HUB (`v1.0.0`)

Panduan ringkas operasional harian untuk setiap peran di dalam platform **FARMO HUB — Integrated Mushroom Management System**.

---

## 1. Platform Owner (`tiramofarm@gmail.com`)

1. **Aktivasi Pertama (First Admin Bootstrap):**
   - Buka aplikasi, klik **Masuk dengan Google** menggunakan akun `tiramofarm@gmail.com`, lalu klik **Aktifkan Platform Owner & Tiramo Farm**.
   - Sistem otomatis membuat workspace utama `tiramo-farm`, 7 role bawaan, dan 16 akun akuntansi standar budidaya jamur.
2. **Platform Command Center (`/platform`):**
   - **Pendaftaran Tenant:** Tinjau pengajuan usaha jamur eksternal, lalu pilih **Setujui** (otomatis membentuk workspace + role bawaan + masa aktif paket) atau **Tolak** dengan alasan jelas.
   - **Manajemen Tenant:** Inspeksi ringkasan tenant, perpanjang masa aktif langganan, tangguhkan sementara, atau hapus tenant secara berlapis.
   - **Paket Langganan:** Tambah/ubah katalog paket harga dan durasi hari.
   - **Monitoring Kuota Spark & Error:** Pantau estimasi penggunaan harian baca/tulis/hapus Firestore (`60% / 75% / 85% / 95%`) serta selesaikan catatan error sistem.

---

## 2. Tenant Super Admin

1. **Tim, Role & Audit Log:**
   - Buka menu **Tim & Role** untuk mengundang anggota via email Google (anggota otomatis aktif saat pertama kali login Google).
   - Buat **Role Kustom** (misal *Kepala Kumbung*, *Staf Gudang*, *Akuntan*) dengan mencentang matriks izin granular sesuai kebutuhan.
   - Tautkan `Investor ID` pada akun ber-role **Investor** atau `Employee ID` pada akun ber-role **Pekerja** agar pembatasan data otomatis aktif.
2. **Integrasi Google Drive:**
   - Buka menu **Google Drive**, klik **Hubungkan Google Drive**, lalu setujui akses akun Drive usaha Anda.
   - Folder `FARMO HUB/` beserta 8 subfolder otomatis dibuat. Anda dapat mengunggah dokumen langsung atau mencabut koneksi kapan saja.
3. **Backup & Restore:**
   - Gunakan menu **Backup & Restore** untuk mengunduh cadangan JSON bertanda tangan SHA-256 (atau langsung simpan ke Google Drive).
   - Untuk pemulihan, unggah file backup → klik **Validasi & Pratinjau Dampak** → periksa ringkasan jumlah dokumen → konfirmasi `tenantId` untuk mengeksekusi **Staged Restore** (snapshot pra-restore dibuat otomatis).
4. **Pengaturan Workspace & Impor Data:**
   - Perbarui nama usaha, alamat, rekening bank, prefix nomor Invoice/PO, PPN default, dan jadwal backup pada menu **Pengaturan & Impor**.
   - Gunakan tab **Impor Excel/CSV** untuk memasukkan daftar Inventaris, Pelanggan, Pemasok, atau Karyawan secara massal dengan pratinjau validasi.

---

## 3. Finance (Keuangan & Investor)

- **Keuangan:** Kelola Chart of Accounts, catat Kas Masuk/Keluar (otomatis membentuk jurnal seimbang), buat Jurnal Umum manual, pantau & lunasi Piutang/Utang, daftarkan Aset Tetap CAPEX dan jalankan Penyusutan bulanan, lalu unduh laporan **Laba Rugi**, **Neraca**, **Neraca Saldo**, dan **Arus Kas** dalam format PDF atau Excel.
- **Investor:** Daftarkan profil investor (total kepemilikan terjaga maksimal 100%) dan catat setoran modal, penarikan, atau bagi hasil yang otomatis membentuk jurnal akuntansi.

---

## 4. Pengelola (Produksi, Inventaris, Pembelian & Penjualan)

- **Produksi:** Daftarkan kumbung beserta kapasitas baglog, buat batch budidaya jamur, perbarui tahapan siklus (`persiapan` → `inokulasi` → `inkubasi` → `pemindahan` → `pembukaan` → `panen` → `selesai`), dan catat log suhu, kelembapan, panen kg, serta baglog gagal harian untuk memantau HPP per kg.
- **Inventaris:** Tambah item SKU, catat mutasi stok masuk/keluar/opname, dan pantau notifikasi stok rendah.
- **Pembelian & Penjualan:** Buat Purchase Order (PO) ke pemasok serta Invoice Penjualan ke pelanggan; klik tombol pratinjau pada invoice untuk mencetak atau mengunduh **PDF**, **PNG**, dan **Excel**.

---

## 5. Investor & Pekerja (Akses Terbatas)

- **Investor:** Hanya melihat portofolio kepemilikan, riwayat setoran/penarikan, dan bagi hasil miliknya sendiri.
- **Pekerja:** Hanya melihat daftar penugasan kerja miliknya, memperbarui status tugas, dan mencatat absensi/aktivitas produksi harian tanpa akses ke modul keuangan maupun investor.
