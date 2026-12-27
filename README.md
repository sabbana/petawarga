# PetaWarga

PetaWarga adalah personal neighborhood map untuk memetakan rumah, mengenali tetangga dan keluarga, serta mencatat perkembangan pengenalan lingkungan secara bertahap. Initial use case: RT 013 dan sekitarnya. Tidak ada data warga riil dalam repository ini.

## Baseline & Keputusan
- Status: `PW-00` (`done`), `PW-01` (`in_progress` — foundation monorepo, PostGIS migration, health/readiness, CI).
- Runtime & Stack (`docs/DECISIONS.md` D15–D17):
  - **Node.js 26 Active LTS** (`.nvmrc`: `26.13.1`), **pnpm `12.31.0`**, **TypeScript `6.0.3`**
  - **Web:** Next.js `16.5.3`, React `19.3.1`, Tailwind CSS `4.3.5` (port `3000`)
  - **API:** NestJS `12.7.6` (CommonJS), TypeORM `1.1.4` (`synchronize: false`), `class-validator` (port `3001`, global prefix `/api/v1`)
  - **Database:** Native macOS Homebrew `postgresql@18` + `postgis` (`3.7.1`) untuk dev lokal; `postgis/postgis:18-3.7` untuk CI/Linux (`infra/compose.yaml` opsional)
  - **Tests:** Vitest (unit & integration & API E2E), Playwright (UI E2E pada task berikutnya)

## Setup Lokal (macOS Apple Silicon)
1. Pilih Node 26 dan instal dependencies:
   ```bash
   nvm use 26.13.1
   pnpm install --frozen-lockfile
   ```
2. Pastikan PostgreSQL 18 + PostGIS 3.7 berjalan secara native via Homebrew (catatan: botol Homebrew `postgis 3.7.1` mendukung `postgresql@18`/`postgresql@19`, bukan `postgresql@17`):
   ```bash
   brew install postgresql@18 postgis
   brew services start postgresql@18
   ```
   Buat role & database lokal (sekali saja; gunakan port `5433` jika port `5432` sudah dipakai instance Postgres lain):
   ```bash
   /opt/homebrew/opt/postgresql@18/bin/createuser -s petawarga || true
   /opt/homebrew/opt/postgresql@18/bin/psql -d postgres -c "ALTER USER petawarga WITH PASSWORD 'petawarga_local_dev';"
   /opt/homebrew/opt/postgresql@18/bin/createdb -O petawarga petawarga_dev || true
   ```
   Jika `brew services start postgresql@18` gagal bind port `5432`, ubah `port = 5433` dan `listen_addresses = '127.0.0.1'` di `/opt/homebrew/var/postgresql@18/postgresql.conf`, restart service, lalu sesuaikan `DATABASE_URL` di `.env` ke `127.0.0.1:5433`.
3. Salin environment example:
   ```bash
   cp .env.example .env
   ```
   Sesuaikan `DATABASE_URL` bila memakai kredensial lokal berbeda. Jangan pernah commit `.env`.
4. Jalankan migrasi & verifikasi:
   ```bash
   pnpm db:migrate
   pnpm db:migrate # idempotence check: tidak ada pending migration
   pnpm lint
   pnpm typecheck
   pnpm test
   pnpm test:integration
   pnpm test:e2e
   pnpm build
   ```
5. Jalankan dev server:
   - API: `pnpm --filter @petawarga/api dev` -> `http://127.0.0.1:3001/api/v1/health/live` & `/health/ready`
   - Web: `pnpm --filter @petawarga/web dev` -> `http://localhost:3000` (rewrite `/api/v1/*` ke `API_INTERNAL_URL` agar same-origin; catatan: untuk `next start`, `rewrites()` dibaca saat `next build`, sedangkan di produksi reverse proxy same-origin menangani `/api/v1/*`)
   - Jika port `3000`/`3001` sedang dipakai aplikasi lokal lain, override misalnya `API_PORT=3101` dan `API_INTERNAL_URL=http://127.0.0.1:3101` pada `next dev -p 3100`.

## Docker Compose (Opsional — Linux / Parity CI)
```bash
docker compose -f infra/compose.yaml up -d db
pnpm db:migrate
```
Untuk membersihkan container/volume lokal:
```bash
docker compose -f infra/compose.yaml down -v
```

## Dokumentasi & Harness
- `AGENTS.md`: aturan agent/developer, source of truth, stop conditions.
- `docs/ASSESSMENT.md`: hasil assessment `PW-00` (stack, provider, POC sintetis, risiko, gaps).
- `docs/DECISIONS.md`: log keputusan `D01`–`D26`.
- `docs/product/`: `PRD.md`, `BUSINESS_RULES.md`.
- `docs/architecture/`: `ARCHITECTURE.md`, `DATA_MODEL.md`, `API_CONTRACT.md`.
- `docs/engineering/STANDARDS.md`: standar kode, testing, security, deployment.
- `docs/BACKLOG.md` & `harness/{STATUS.md,tasks.json,QA_CHECKLIST.md}`.
- `.github/pull_request_template.md` & `.github/workflows/ci.yml`.
