# Deployment Runbook — Vercel + Neon Postgres + Cloudflare R2 + Resend (`D35`)

> [!IMPORTANT]
> Gunakan **data sintetis** terlebih dahulu pada staging/POC. Sebelum memasukkan data warga asli atau membuka akses publik/multi-pengguna, selesaikan review hukum formal **UU PDP (UU No. 27/2022)** dan **OSM ODbL** (`D30`, `D33`).

## Arsitektur
- **Project Vercel 1 — Web (`apps/web`)**: Next.js 16 (Node.js `26.x`), rewrite same-origin `/api/v1/*` → domain API agar cookie `__Host-pw_session` dan CSRF tetap bekerja tanpa isu cross-site.
- **Project Vercel 2 — API (`apps/api`)**: NestJS 12 CommonJS (`api/index.js` → `dist/serverless.js`, Node.js `26.x`).
- **Database — Neon Postgres**: ekstensi `postgis` & `btree_gist`, runtime memakai **pooled URL (`-pooler`)**, migrasi memakai **direct URL**.
- **Object Storage — Cloudflare R2 (Privat)**: tanpa public bucket; semua akses foto lewat proxy terotorisasi API (`Cache-Control: private, no-store`). Batas upload diturunkan ke **`4 MB`** agar aman di bawah limit body Vercel Serverless (`4.5 MB`).
- **Email Relay — Resend**: verifikasi email (`24 jam`), reset kata sandi (`30 menit`, mencabut semua sesi lama), dan undangan ruang kerja `SHARED` (bila email diisi).

---

## 1. Siapkan Neon Postgres
1. Buat project Neon (region terdekat, mis. `ap-southeast-1` Singapore).
2. Di **SQL Editor** Neon, pastikan ekstensi tersedia:
   ```sql
   CREATE EXTENSION IF NOT EXISTS postgis;
   CREATE EXTENSION IF NOT EXISTS btree_gist;
   ```
3. Catat dua connection string (keduanya wajib `?sslmode=require`):
   - **Pooled** (`-pooler`): isi ke `DATABASE_URL` di Vercel API.
   - **Direct** (non-pooler): isi ke `DATABASE_DIRECT_URL` untuk menjalankan migrasi.
4. Jalankan migrasi dari mesin lokal/CI dengan environment Neon (**jangan** commit kredensial):
   ```bash
   DATABASE_URL="<pooled-url>" DATABASE_DIRECT_URL="<direct-url>" pnpm db:migrate
   DATABASE_URL="<pooled-url>" DATABASE_DIRECT_URL="<direct-url>" pnpm db:migrate
   ```
   Pastikan run kedua mencetak `No migrations are pending`.

## 2. Siapkan Cloudflare R2 (Privat)
1. Buat bucket privat (mis. `petawarga-photos-prod`) — **Public Access: Disabled**.
2. Buat API Token R2 dengan izin **Object Read & Write** hanya untuk bucket tersebut.
3. Catat:
   - `S3_BUCKET` = nama bucket
   - `S3_REGION` = `auto`
   - `S3_ENDPOINT` = `https://<account_id>.r2.cloudflarestorage.com`
   - `S3_ACCESS_KEY_ID` & `S3_SECRET_ACCESS_KEY`
   - `S3_FORCE_PATH_STYLE` = `false`

## 3. Siapkan Resend
1. Tambahkan dan verifikasi domain pengirim (DKIM & SPF) di dashboard Resend.
2. Buat API Key Resend khusus environment (minimal permission: *Sending access*).
3. Catat `RESEND_API_KEY` dan `MAIL_FROM` (mis. `PetaWarga <no-reply@domain-anda.com>`).

## 4. Buat Project Vercel API (`apps/api`)
- Import repo `https://github.com/sabbana/petawarga`
- **Root Directory:** `apps/api`
- **Node.js Version:** `26.x`
- **Framework Preset:** Other *(config otomatis dari `apps/api/vercel.json`)*
- **Environment Variables:**
  ```env
  NODE_ENV=production
  LOG_LEVEL=info
  CORS_ORIGIN=https://<domain-web-anda>
  APP_PUBLIC_URL=https://<domain-web-anda>
  DATABASE_URL=<neon-pooled-url>?sslmode=require
  DATABASE_DIRECT_URL=<neon-direct-url>?sslmode=require
  DB_CONNECT_TIMEOUT_MS=5000
  DB_STATEMENT_TIMEOUT_MS=5000
  PHOTO_STORAGE_BACKEND=s3
  S3_BUCKET=<nama-bucket-r2>
  S3_REGION=auto
  S3_ENDPOINT=https://<account_id>.r2.cloudflarestorage.com
  S3_ACCESS_KEY_ID=<r2-access-key>
  S3_SECRET_ACCESS_KEY=<r2-secret-key>
  S3_FORCE_PATH_STYLE=false
  MAIL_PROVIDER=resend
  RESEND_API_KEY=<re_xxx>
  MAIL_FROM=PetaWarga <no-reply@domain-anda.com>
  DISCOVERY_PROVIDER=fake
  ```
- Deploy dan catat domain API (mis. `https://petawarga-api.vercel.app`), lalu cek:
  `curl -i https://<domain-api>/api/v1/health/ready` → harus `200 {"status":"ok"}`.

## 5. Buat Project Vercel Web (`apps/web`)
- Import repo yang sama ke project Vercel kedua
- **Root Directory:** `apps/web`
- **Node.js Version:** `26.x`
- **Framework Preset:** Next.js *(config otomatis dari `apps/web/vercel.json`)*
- **Environment Variables:**
  ```env
  API_INTERNAL_URL=https://<domain-api>
  NEXT_PUBLIC_APP_URL=https://<domain-web-anda>
  NEXT_PUBLIC_ESRI_API_KEY=
  NEXT_PUBLIC_MAP_STREET_STYLE_URL=
  NEXT_PUBLIC_MAP_STREET_ATTRIBUTION=
  ```
- Deploy → pastikan `CORS_ORIGIN` dan `APP_PUBLIC_URL` di project API sudah cocok persis dengan domain Web final, lalu redeploy API bila berubah.

## 6. Checklist Smoke Test Pasca-Deploy
1. `GET https://<domain-web>/api/v1/health/ready` → `200`.
2. Registrasi akun uji sintetis → cek cookie `__Host-pw_session` (`HttpOnly`, `Secure`, `SameSite=Lax`) & email verifikasi masuk lewat Resend → klik `/verify-email?token=...`.
3. `POST /forgot-password` → klik `/reset-password?token=...` → verifikasi sesi lama dicabut & bisa login dengan password baru.
4. Buat workspace `SHARED` + invite email → verifikasi email undangan masuk & link `/invitations/accept?token=...` bekerja sekali pakai.
5. Upload foto `<= 4 MB` → verifikasi tersimpan di R2 privat, tidak punya URL publik, `Cache-Control: private, no-store`, dan file `> 4 MB` ditolak.
6. Uji `Discovery` (`DISCOVERY_PROVIDER=overture` opsional setelah cek timeout function `maxDuration: 60`).
7. Uji public share non-hunian (`/share/[token]`) → `robots: noindex, nofollow`, zero PII, cabut instan `404`.
8. Hapus data uji sintetis & pantau log Vercel.

## 7. CI/CD Otomatis via GitHub Actions (Push ke `main`)
Workflow [deploy-production.yml](../.github/workflows/deploy-production.yml) berjalan otomatis setiap kali ada push ke `main` (atau manual lewat **workflow_dispatch**) dengan urutan aman:
1. **`verify`** — memanggil ulang [ci.yml](../.github/workflows/ci.yml) (`lint`, `typecheck`, `test`, `db:migrate` ×2 pada PostGIS `18-3.7`, `test:integration`, `test:e2e`, `build`).
2. **`migrate-db`** — menjalankan `pnpm db:migrate` (×2 idempoten) ke Neon memakai `DATABASE_DIRECT_URL`.
3. **`deploy-api`** — menjalankan `vercel pull` → `vercel build --prod` → `vercel deploy --prebuilt --prod` dari root monorepo, lalu smoke check `/api/v1/health/ready`.
4. **`deploy-web`** — deploy `apps/web` setelah API sehat, lalu smoke check `/login` dan proxy `/api/v1/health/ready`.

> `apps/api/vercel.json` dan `apps/web/vercel.json` menyetel `"git": { "deploymentEnabled": false }` agar Vercel tidak menjalankan build ganda bersamaan dengan GitHub Actions.

### GitHub Secrets yang Wajib Diisi
Tambahkan di **GitHub Repo → Settings → Secrets and variables → Actions** (atau pada Environment **`production`** bila ingin approval manual opsional):

| Secret | Keterangan |
|---|---|
| `VERCEL_TOKEN` | Personal Access Token dari Vercel Account Settings → Tokens |
| `VERCEL_ORG_ID` | Team/User ID Vercel (`orgId` di `.vercel/project.json` atau Dashboard) |
| `VERCEL_API_PROJECT_ID` | Project ID untuk project Vercel **`apps/api`** |
| `VERCEL_WEB_PROJECT_ID` | Project ID untuk project Vercel **`apps/web`** |
| `DATABASE_URL` | Connection string **pooled** (`-pooler`) Neon dengan `?sslmode=require` |
| `DATABASE_DIRECT_URL` | Connection string **direct** (non-pooler) Neon dengan `?sslmode=require` |
| `API_PROD_URL` *(opsional)* | Domain kustom API untuk target smoke check (default: URL deploy terakhir) |
| `WEB_PROD_URL` *(opsional)* | Domain kustom Web untuk target smoke check (default: URL deploy terakhir) |

*(Env runtime seperti `RESEND_API_KEY`, `MAIL_FROM`, `S3_*`, `CORS_ORIGIN`, `APP_PUBLIC_URL`, dan `API_INTERNAL_URL` tetap disimpan di **Environment Variables masing-masing project Vercel**, bukan di repo).*

---

## Keterbatasan yang Diketahui
- Rate limiter (`AuthRateLimiter` & `PublicShareViewController`) masih in-memory per instance serverless; sebelum trafik publik tinggi, pindahkan ke Postgres/Redis terdistribusi.
- Binary native `argon2` dan `sharp` wajib diverifikasi langsung saat build pertama di Linux Vercel (`pnpm` `allowBuilds` hanya mengizinkan `argon2` — bila Vercel memblokir native build `sharp`, tambahkan ke `allowBuilds` dan re-deploy).
- `DiscoveryService` di Vercel (`VERCEL=1`) menjalankan job secara bounded inline agar tidak terbekukan setelah response HTTP terkirim.
- Backup/PITR Neon dan aturan retensi/enripsi bucket R2 harus diaktifkan sebelum data warga asli digunakan.
