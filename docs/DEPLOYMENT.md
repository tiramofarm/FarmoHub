# Panduan Deployment & Konfigurasi FARMO HUB

Panduan ini mencakup penyiapan FARMO HUB pada **Pengembangan Lokal / Google AI Studio**, **GitHub**, **Vercel (Utama)**, **Netlify (Alternatif)**, **Firebase Spark Only**, dan **Google Drive OAuth 2.0**.

---

## 1. Konfigurasi Firebase (Spark Plan Only — Proyek Pribadi)

1. Buka [Firebase Console](https://console.firebase.google.com/) dan buat/pilih proyek Firebase pada **Spark Plan (Gratis)**.
2. Aktifkan **Authentication → Sign-in method → Google**.
3. Aktifkan **Cloud Firestore** (pilih lokasi terdekat Indonesia, misal `asia-southeast2` Jakarta atau `asia-southeast1` Singapore).
4. Buka **Project Settings → General → Your apps (Web)** untuk memperoleh nilai:
   - `NEXT_PUBLIC_FIREBASE_API_KEY`
   - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
   - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
   - `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
   - `NEXT_PUBLIC_FIREBASE_APP_ID`
5. Buka **Project Settings → Service accounts → Generate new private key** (JANGAN pernah simpan file JSON ke GitHub!). Salin 3 nilai berikut ke environment variables server:
   - `FIREBASE_ADMIN_PROJECT_ID`
   - `FIREBASE_ADMIN_CLIENT_EMAIL`
   - `FIREBASE_ADMIN_PRIVATE_KEY` (pastikan `\n` dipertahankan dalam string).
6. Deploy file aturan keamanan `firestore.rules` ke proyek Firebase Anda:
   ```bash
   firebase deploy --only firestore:rules
   ```

---

## 2. Pengembangan Lokal & GitHub

1. Salin `.env.example` menjadi `.env.local` (file `.env.local` diabaikan oleh `.gitignore`).
2. Isi variabel Firebase Client dan Firebase Admin pada `.env.local`.
3. Jalankan pengembangan lokal:
   ```bash
   npm install
   npm run dev
   ```
4. Verifikasi sebelum push ke GitHub:
   ```bash
   npm run lint
   npm run lint:rules
   npm run build
   ```
5. Pastikan **tidak ada** file `.env`, `.env.local`, atau service account JSON di dalam commit GitHub.

---

## 3. Deployment Utama — Vercel

1. Hubungkan repositori GitHub FARMO HUB di dashboard [Vercel](https://vercel.com/).
2. Framework preset otomatis terdeteksi sebagai **Next.js**.
3. Masukkan seluruh environment variables dari `.env.example` di **Settings → Environment Variables**.
4. Tambahkan domain Vercel Anda (misal `farmohub.vercel.app`) ke:
   - **Firebase Console → Authentication → Settings → Authorized domains**
   - **Google Cloud Console → OAuth 2.0 Redirect URIs**: `https://<domain-anda>/api/drive/callback`
5. Deploy! File `vercel.json` sudah mengarahkan region serverless ke `sin1` (Singapore) untuk latensi rendah di Indonesia.

---

## 4. Deployment Alternatif — Netlify

1. Hubungkan repositori GitHub di dashboard [Netlify](https://app.netlify.com/).
2. File `netlify.toml` sudah mengonfigurasi build `npm run build`, publish `.next`, dan plugin `@netlify/plugin-nextjs`.
3. Masukkan seluruh environment variables yang sama pada **Site configuration → Environment variables**.
4. Tambahkan domain Netlify ke **Authorized domains** Firebase Auth dan Redirect URI OAuth Google Drive.

---

## 5. First Admin Bootstrap (Instalasi Pertama)

1. Pastikan `PLATFORM_BOOTSTRAP_EMAIL="tiramofarm@gmail.com"` terpasang di environment server.
2. Buka aplikasi dan klik **Masuk dengan Google** menggunakan akun `tiramofarm@gmail.com`.
3. Klik tombol **Aktifkan Platform Owner & Tiramo Farm**.
4. Sistem mengeksekusi transaksi atomik membentuk Platform Owner, workspace `tiramo-farm`, dan 7 role bawaan, lalu menonaktifkan bootstrap pertama secara permanen.

---

## 6. Integrasi Google Drive per Tenant (OAuth 2.0 + Enkripsi Server)

Setiap workspace menghubungkan akun Google Drive pribadinya sendiri. Token refresh dienkripsi di server menggunakan **AES-256-GCM** dan tidak pernah dikirim ke browser.

1. Buka [Google Cloud Console](https://console.cloud.google.com/) → aktifkan **Google Drive API**.
2. Konfigurasikan **OAuth consent screen** dengan scope `https://www.googleapis.com/auth/drive.file` dan `https://www.googleapis.com/auth/userinfo.email`.
3. Buat **OAuth 2.0 Client ID (Web application)** dan daftarkan Authorized Redirect URI:
   - Lokal: `http://localhost:3000/api/drive/callback`
   - Produksi: `https://<domain-anda>/api/drive/callback`
4. Siapkan kunci enkripsi server (minimal 32 byte acak) dan simpan pada environment variables:
   - `GOOGLE_OAUTH_CLIENT_ID`
   - `GOOGLE_OAUTH_CLIENT_SECRET`
   - `GOOGLE_OAUTH_REDIRECT_URI`
   - `TOKEN_ENCRYPTION_KEY` (contoh generate: `openssl rand -hex 32`)
   - `OAUTH_STATE_SECRET` (contoh generate: `openssl rand -hex 32`)
5. Setelah terhubung dari menu **Google Drive** di workspace, sistem otomatis membuat folder `FARMO HUB/` beserta 8 subfolder (`Backup`, `Documents`, `Invoices`, `Finance`, `Production`, `Inventory`, `Attachments`, `Exports`).

---

## 7. Backup Terjadwal Tanpa Firebase Blaze

FARMO HUB menyediakan endpoint `/api/cron/scheduled-backup` yang dilindungi header `Authorization: Bearer <CRON_SECRET>` agar backup otomatis berjalan tanpa Cloud Functions:

1. Tetapkan `CRON_SECRET` di environment variables server.
2. **Vercel**: `vercel.json` sudah menyertakan cron harian `0 19 * * *` (02:00 WIB) yang memanggil `/api/cron/scheduled-backup`.
3. **Netlify / GitHub Actions**: jadwalkan permintaan `POST` ke `https://<domain-anda>/api/cron/scheduled-backup` dengan header `Authorization: Bearer $CRON_SECRET`.
4. Hanya workspace yang mengaktifkan jadwal backup pada menu **Backup & Restore** dan telah terhubung ke Google Drive yang akan diproses.

