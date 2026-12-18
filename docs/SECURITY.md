# Spesifikasi Keamanan & Kepatuhan FARMO HUB (`v1.0.0`)

Dokumen ini merangkum arsitektur pertahanan berlapis (*defense-in-depth*) yang diterapkan pada FARMO HUB untuk menjaga isolasi data multi-tenant, integritas akuntansi, dan kerahasiaan kredensial pada lingkungan **Firebase Spark Plan Only**.

---

## 1. Isolasi Multi-Tenant 3 Lapis

1. **Lapis 1 — Middleware & Repository Server (`src/middleware/auth-guard.ts`, `src/repositories/tenant-data.repository.ts`)**:
   - Seluruh endpoint `/api/tenants/[tenantId]/*` wajib memverifikasi Firebase ID Token melalui Firebase Admin SDK dan memastikan `email_verified === true`.
   - Nilai `tenantId` dan `role` dari body atau query client **tidak pernah dipercaya**; sistem membaca dokumen `tenantMemberships/{tenantId}_{uid}` dan `tenants/{tenantId}/roles/{roleId}` langsung dari Firestore.
   - Seluruh operasi baca/tulis/cari/ekspor/impor/restore hanya menyentuh subkoleksi di bawah `tenants/{verifiedTenantId}/...` dan memeriksa kesesuaian field `doc.tenantId === verifiedTenantId`.
2. **Lapis 2 — Hardened Firestore Security Rules (`firestore.rules`)**:
   - Aturan default menolak seluruh akses (`allow read, write: if false`).
   - Seluruh koleksi operasional Phase 4–7 serta koleksi rahasia `driveIntegration` diblokir dari akses SDK browser langsung dan hanya dimediasi oleh API server terotorisasi.
   - `activityLogs` bersifat *append-only* (pembaruan dan penghapusan permanen dilarang).
3. **Lapis 3 — Isolasi File Google Drive**:
   - Setiap tenant menghubungkan akun Google Drive miliknya sendiri.
   - Metadata kepemilikan dicatat pada `tenants/{tenantId}/driveFiles/{id}`; permintaan file milik tenant lain langsung ditolak.

---

## 2. Atomic First Admin Bootstrap & Manajemen Akun

- Bootstrap Platform Owner pertama dikunci ke `PLATFORM_BOOTSTRAP_EMAIL` (`tiramofarm@gmail.com`) dan dieksekusi di dalam **Firestore Transaction atomik**.
- Setelah `platformSettings/global.bootstrapCompleted` bernilai `true`, endpoint bootstrap tidak dapat diklaim ulang oleh siapa pun.
- Menghapus anggota dari workspace hanya menonaktifkan/menghapus dokumen `tenantMemberships/{tenantId}_{uid}` dan **tidak pernah menghapus akun global Firebase Authentication** pengguna tersebut.
- Sistem melarang penurunan atau penghapusan **Tenant Super Admin terakhir** dalam sebuah workspace.

---

## 3. RBAC Granular & Anti-Privilege Escalation

- Evaluasi izin memeriksa 15 modul x 9 aksi (`view`, `create`, `edit`, `delete`, `approve`, `export`, `import`, `manage`, `restore`) di server sebelum menjalankan layanan bisnis.
- **Anti-Eskalasi**: Pengguna tidak dapat mengubah role miliknya sendiri; hanya `tenant_super_admin` yang dapat menetapkan role `tenant_super_admin`.
- **Row-Level Data Scoping**:
  - Role `investor` (`dataScope: own_investor`) hanya memperoleh profil, mutasi modal, dan bagi hasil yang terikat ke `linkedInvestorId` / `linkedUid` miliknya.
  - Role `pekerja` (`dataScope: own_tasks`) hanya memperoleh tugas dan absensi yang terikat ke `linkedEmployeeId` / `linkedUid` miliknya.

---

## 4. Enkripsi Token OAuth Google Drive (Server-Only Vault)

- Parameter `state` OAuth ditandatangani menggunakan **HMAC-SHA256** (`OAUTH_STATE_SECRET`), terikat pada `tenantId`, `uid`, `nonce`, dan masa berlaku 10 menit (perlindungan CSRF).
- Refresh token Google Drive dienkripsi menggunakan **AES-256-GCM** dengan IV acak 12 byte dan *authentication tag* (`TOKEN_ENCRYPTION_KEY`), disimpan di `tenants/{tenantId}/driveIntegration/config`.
- Access token dan refresh token **tidak pernah** dikirim ke browser, tidak ditulis ke log aplikasi, dan **selalu dikecualikan** dari paket backup JSON.

---

## 5. Integritas Transaksi, Staged Restore & Reset Data

- **Double-Entry Accounting**: Server menolak setiap jurnal apabila `totalDebit !== totalCredit`, baris kurang dari 2, atau nominal negatif.
- **Idempotensi & Counter Atomik**: Nomor dokumen (`INV-YYYY-xxxx`, `PO-YYYY-xxxx`) menggunakan counter atomik Firestore; transaksi keuangan/penjualan mendukung `idempotencyKey` untuk mencegah duplikasi ganda (*double submission*).
- **Staged Restore 5 Tahap**: Memverifikasi format paket, validitas checksum **SHA-256**, kecocokan mutlak `manifest.tenantId === activeTenantId`, skema data, serta membuat **snapshot pra-restore otomatis** sebelum menulis dalam batch aman ($\le 380$ operasi/batch).
- **Reset Data Operasional Berlapis**: Memerlukan kecocokan persis `tenantId`, frasa konfirmasi `RESET DATA OPERASIONAL`, izin `settings.manage`, serta membuat backup pengaman otomatis sebelum penghapusan.
- **Scheduled Backup Endpoint**: `/api/cron/scheduled-backup` dilindungi verifikasi konstan-waktu terhadap `Authorization: Bearer <CRON_SECRET>`.
