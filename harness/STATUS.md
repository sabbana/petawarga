# Project state / session handoff
Baseline 2026-12-27. `PW-00` (`done`) and `PW-01` (`done`) approved and merged to `main`. Ready for `PW-02`.
- Current phase: Phase 1 — Auth, Session & Private Workspace (`PW-02`).
- Current task: PW-02 (`pending`, plan written at `docs/superpowers/plans/2026-12-27-pw02-auth-workspace.md`).
- Next gate: Approve `PW-02` plan & start branch `feat/pw-02-auth-workspace`.
- Branch/commit: `main` (after merging `feat/pw-01-foundation`).
- Tests: `PW-01` independent review checks all passed (`frozen install`, `lint`, `typecheck`, `test` 5/5, `db:migrate`, `test:integration` 2/2, `test:e2e` 4/4, `build`).
- Blockers: None for `PW-02`. Deferred future gates per `docs/DECISIONS.md`: authorized RT 013 area (`PW-05`/`PW-11`), final prod map tile host/hosting/email (`PW-11`), ODbL & UU PDP legal review (`PW-11`).
- Approved decisions: D01–D04, D15–D26 (see `docs/DECISIONS.md`).

## Update template (append for each task)
Date / agent / task:
Branch / commit:
Status (pending/in_progress/blocked/in_review/done):
Scope / BR + P IDs:
Files and migrations:
Commands + actual results:
Manual QA / screenshots (synthetic):
Known limitations / failed or unrun checks:
Decision changes / approver:
Review outcome / next task:

## Task log
### 2026-12-27 / Lead Software Engineer (AI) / PW-00
- Branch / commit: `main` (`5b6704a` baseline).
- Status: `done` (approved by Product Owner via interactive Q&A; `OD-01`–`OD-12` recorded as `D15`–`D26` in `docs/DECISIONS.md`).
- Evidence: `docs/ASSESSMENT.md`.

### 2026-12-27 / Lead Software Engineer (AI) / PW-01
- Branch / commit: `feat/pw-01-foundation` (commit recorded right after harness update).
- Status: `in_review`
- Scope / BR + P IDs: Foundation monorepo (`@petawarga/contracts`, `@petawarga/api`, `@petawarga/web`), strict TS 6.0.3, Node 26.13.1, pnpm 12.31.0, CommonJS NestJS 12.7.6 + TypeORM 1.1.4 (`synchronize: false`), native Homebrew PostgreSQL 18.7 + PostGIS 3.7.1, `validateEnv`, `0001-enable-postgis.ts`, `GET /api/v1/health/live` & `/health/ready`, `.github/workflows/ci.yml`, `infra/compose.yaml`, `README.md`. No domain features yet.
- Files and migrations:
  - Root: `.gitignore`, `.prettierignore`, `.nvmrc`, `.env.example`, `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `tsconfig.base.json`, `eslint.config.mjs`, `prettier.config.mjs`, `infra/compose.yaml`, `.github/pull_request_template.md`, `.github/workflows/ci.yml`, `README.md`.
  - `packages/contracts`: `package.json`, `tsconfig.json`, `src/index.ts`, `test/contracts.spec.ts`.
  - `apps/api`: `package.json`, `tsconfig.json`, `tsconfig.build.json`, `vitest*.config.mts`, `src/main.ts`, `src/app.module.ts`, `src/common/config/env.ts`, `src/db/data-source.ts`, `src/db/migrations/0001-enable-postgis.ts`, `src/modules/health/{health.module.ts,health.controller.ts,health.service.ts}`, `test/{env.spec.ts,db.integration.spec.ts,health.e2e-spec.ts}`.
  - `apps/web`: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.mts`, `src/app/{layout.tsx,globals.css,page.tsx}`, `test/page.spec.ts`.
  - Migration: `EnablePostgis1735261200001` (`CREATE EXTENSION IF NOT EXISTS postgis`; no `DROP EXTENSION` in `down()`).
- Commands + actual results:
  - `pnpm install --frozen-lockfile` -> passed (`76ms`, lockfile passes supply-chain policies).
  - `pnpm peers check` -> `No peer dependency issues found`.
  - `pnpm audit --audit-level=high` -> `No known vulnerabilities found`.
  - `pnpm db:migrate` (run 1) -> `Migration EnablePostgis1735261200001 has been executed successfully.`
  - `pnpm db:migrate` (run 2) -> `No migrations are pending`.
  - `pnpm lint` -> passed across all 3 packages.
  - `pnpm typecheck` -> passed across all 3 packages.
  - `pnpm test` -> passed (`contracts` 1/1, `api` 3/3, `web` 1/1).
  - `pnpm test:integration` -> passed (`db.integration.spec.ts` 2/2: `postgis_migration_available`, `migrate_repeat_no_pending`).
  - `pnpm test:e2e` -> passed (`health.e2e-spec.ts` 4/4: live independent of DB 200, DB down sanitized 503, PostGIS missing sanitized 503, live PostGIS 200).
  - `env -u NODE_ENV pnpm build` -> passed (`contracts` tsc, `api` tsc, `web` Next.js 16.5.3 Turbopack).
  - Live smoke on isolated free ports (`API_PORT=3101`, `next dev -p 3100`, `API_INTERNAL_URL=http://127.0.0.1:3101`):
    - `GET http://127.0.0.1:3101/api/v1/health/live` -> `{"status":"ok"} [HTTP 200]`
    - `GET http://127.0.0.1:3101/api/v1/health/ready` -> `{"status":"ok"} [HTTP 200]`
    - `GET http://127.0.0.1:3100/` -> `HTTP 200` with `<h1 ...>PetaWarga</h1>`
    - `GET http://127.0.0.1:3100/api/v1/health/live` -> `{"status":"ok"} [HTTP 200]`
    - `GET http://127.0.0.1:3100/api/v1/health/ready` -> `{"status":"ok"} [HTTP 200]`
  - `git ls-files | grep -E '(^|/)\.env$'` -> `OK: no tracked .env`.
- Manual QA / screenshots (synthetic): Root HTML shell verified via curl; no visual screenshot captured.
- Known limitations / failed or unrun checks:
  - Homebrew `postgis 3.7.1` bottle ships extension builds for `postgresql@18`/`postgresql@19` only (not `postgresql@17`). Installed `postgresql@18` (`18.7`) and aligned `D16`, `infra/compose.yaml`, and `.github/workflows/ci.yml` to `postgis/postgis:18-3.7`.
  - Pre-existing processes on this Mac already bound ports `5432` (Postgres), `3000`, and `3001` (Node). Configured Homebrew `postgresql@18` on `127.0.0.1:5433` (in local gitignored `.env`) and ran live smoke on `3100`/`3101`.
  - `eslint@9.39.5` is marked deprecated by npm/pnpm, kept intentionally because `eslint-config-next@16.5.3` plugin peers require `eslint ^9`.
  - `data-source.ts` uses `statement_timeout: Math.max(config.dbStatementTimeoutMs, 60000)` because cold `CREATE EXTENSION postgis` exceeded the API's 5s timeout on first run.
  - `next build` requires `NODE_ENV` unset/production (fixed in `.github/workflows/ci.yml` via `env -u NODE_ENV pnpm build`).
  - `next.config.ts` `rewrites()` evaluates `API_INTERNAL_URL` at build time for `next start` (dynamic in `next dev`); production uses a same-origin reverse proxy.
  - Pre-existing starter-pack markdown files fail `prettier --check` (not reformatted to avoid unrelated diffs).
  - GitHub Actions CI has not run remotely yet (no Git remote configured).
  - `postgresql@17` remains installed via Homebrew (unused); user may remove it with `brew uninstall postgresql@17` if desired.
- Decision changes / approver: `D16` updated factually from `postgresql@17` to `postgresql@18` + `postgis 3.7.1` (matching `postgis/postgis:18-3.7`) because Homebrew's `postgis 3.7.1` bottle only supports PG 18/19.
- Review outcome / next task: `in_review` — STOP before `PW-02`.

### 2026-12-27 / Lead Software Engineer (AI) / PW-01 Independent Review
- Branch / commit: `feat/pw-01-foundation` (`085f7c6`..`6a3465f`) reviewed against `main` (`5b6704a`) and merged into `main`.
- Status: `done` (zero blocking defects).
- Checks re-run independently: `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm db:migrate` (no pending), `pnpm test:integration` (2/2), `pnpm test:e2e` (4/4), `env -u NODE_ENV pnpm build` — **all passed**.
- Non-blocking review notes carried into `PW-02`:
  - `R1`: `HealthService.ready()` relies on DB `statement_timeout` (5s); OK for `PW-01`.
  - `R2`: `apps/api/src/app.module.ts` calls `validateEnv(process.env)` at module import time; refactor to DI `ConfigModule`/`APP_CONFIG` in `PW-02` for cleaner testing.
  - `R3`: `apps/api/src/main.ts` single-origin CORS should be aligned with CSRF/Origin guard in `PW-02`.
  - `R4`: `.github/workflows/ci.yml` has not run remotely yet (no Git remote configured).
  - `R5`: Keep subsequent migration timestamps > `1735261200001`.
- Next task: `PW-02` — Auth + session + private workspace + tenant guard (plan prepared at `docs/superpowers/plans/2026-12-27-pw02-auth-workspace.md`).
