# Arsitektur Teknis FARMO HUB (`v1.0.0`)

## 1. Ketentuan Arsitektur Permanen
1. **Firebase Spark Plan Only** — Tanpa Firebase Cloud Functions, tanpa Extensions berbayar, tanpa ketergantungan Firebase Storage.
2. **Single Firestore Database dengan Multi-Tenant Isolation** — Isolasi menggunakan `tenantId` (`tiramo-farm`, `tenant-a`, dst.) pada struktur jalur dokumen, validasi API server, dan Firestore Security Rules.
3. **Google Drive Individual per Tenant** — Setiap workspace menghubungkan akun Google Drive miliknya sendiri melalui OAuth 2.0 dengan enkripsi refresh token **AES-256-GCM** di server; tidak ada pencampuran file antar-tenant.
4. **Portabilitas Multi-Host** — Dapat dikembangkan melalui Google AI Studio & GitHub, lalu di-deploy langsung ke **Vercel** (`vercel.json`) atau **Netlify** (`netlify.toml`) tanpa menulis ulang kode inti.

---

## 2. Pemisahan Lapisan (Clean Architecture)

- `src/app/` — Next.js App Router pages (`/`, `/register`, `/platform`, `/workspace`) dan API Route Handlers (`/api/auth/*`, `/api/platform/*`, `/api/tenants/[tenantId]/*`, `/api/drive/callback`, `/api/cron/scheduled-backup`).
- `src/components/` — Komponen UI reusable (`Button`, `Modal`, `Toast`, `Charts`, `States`, `ThemeSwitcher`, `AppShell`).
- `src/features/` — Modul fitur client per domain (`auth`, `platform`, `registration`, dan 11 modul penuh `workspace`).
- `src/middleware/` — Verifikasi Firebase ID Token, isolasi keanggotaan tenant, gerbang masa aktif langganan, dan evaluasi matriks RBAC.
- `src/services/` — Logika bisnis modular (`bootstrap`, `platform`, `rbac`, `finance`, `investor`, `production`, `inventory`, `trade`, `hr`, `drive`, `backup`, `workspace-ops`).
- `src/repositories/` — Akses Firestore terisolasi (`platform.repository`, `tenant-data.repository`, `quota.repository`) dengan pencatatan estimasi operasi kuota Spark.
- `src/lib/` — Firebase Client SDK, Firebase Admin SDK (server-only), dan Crypto Vault (`AES-256-GCM`, `HMAC-SHA256`, `SHA-256`).
- `src/schemas/` & `src/types/` — Validasi input Zod v4 & kontrak TypeScript strict yang sinkron dengan `firebase-blueprint.json`.
- `src/utils/` — Formatter Rupiah/WIB dan Document Export Engine (`jsPDF`, `SheetJS/xlsx`, Canvas PNG resolusi tinggi).

---

## 3. Alur Keamanan Permintaan API

1. Client mengirimkan header `Authorization: Bearer <Firebase ID Token>`.
2. Server memverifikasi token lewat `getAdminAuth().verifyIdToken(token)` dan memastikan `email_verified === true`.
3. Server **tidak pernah** mempercayai `tenantId` atau `role` dari body/query frontend; seluruh pengecekan keanggotaan dan hak akses dibaca dari `tenantMemberships/{tenantId}_{uid}` dan `tenants/{tenantId}/roles/{roleId}`.
4. Seluruh operasi bisnis memvalidasi payload dengan Zod, menerapkan pembatasan data baris (*row-level scoping*) untuk Investor/Pekerja, dan mencatat audit trail ke `tenants/{tenantId}/activityLogs` yang bersifat *append-only*.
