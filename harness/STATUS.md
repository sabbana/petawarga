# Project state / session handoff
Baseline 2026-12-30. `PW-00`–`PW-10`, `PW-12`, `PW-13` (`done`). `PW-14`–`PW-16`, `PW-18`–`PW-20` (`in_review`). `PW-11`, `PW-17`, `PW-21` (`blocked` on external infra/legal gates). Production live at `https://petawarga-web.vercel.app` & `https://petawarga-api.vercel.app` (Vercel `sin1` Singapore + Neon Singapore `ap-southeast-1`, `main` deployed at `928b44c`, synthetic data only).
- Current phase: Phase 4 + Post-MVP Polish (`D37`–`D42`).
- Current task: Completed Public Shop/Facility Details & Opt-In Multi-Image Photo Gallery (`D42`, migration `0021-public-share-photo-gallery.ts`) locally on `main` (awaiting PO review & `push` confirmation).
- Next gate: Product Owner review & push confirmation (Neon will auto-apply `0017-incidents.ts`), plus external production gates (**Cloudflare R2** critical for persistent incident photos, distributed rate limiter, Resend, Neon scheduled backups, RT 013 Overture check + Protomaps PMTiles, formal UU PDP & ODbL legal review) before real resident/public rollout.
- Branch/commit: `feat/pw-11-poc-readiness` (base `main` `6b8b59e`).
- Tests: Full suite passed (`frozen install`, `peers` 0, `audit` 0, `lint`, `typecheck`, `db:migrate`, unit `1/1` + `18/18` + `11/11`, integration `11/11`, API E2E `27/27`, Playwright `360px` mobile E2E `1/1` in `2.1s`, `build` 8 static/dynamic routes incl. `/privacy`), plus `pg_dump`/`pg_restore` drill and Esri v2 `HTTP 200`.
- Tests: `PW-10` unit (contracts 1/1, api 16/16, web 11/11), integration (9 files, 11/11), API E2E (10 files, 27/27), lint, typecheck, build, frozen install, peers, audit, and migration check all passed.
- Tests: `PW-09` unit (contracts 1/1, api 16/16, web 9/9), integration (9 files, 11/11), API E2E (9 files, 26/26), lint, typecheck, build, frozen install, peers, audit, and migration idempotence all passed.
- Tests: `PW-08` unit (contracts 1/1, api 14/14, web 9/9), integration (8 files, 10/10), API E2E (8 files, 25/25), lint, typecheck, build, and migration idempotence all passed.
- Blockers: None for `PW-07`. Deferred future gates per `docs/DECISIONS.md`: authorized RT 013 area & Overture Maps regional extract (`PW-11`), final prod map tile host/hosting/email (`PW-11`), ODbL & UU PDP legal review (`PW-11`).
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

### 2026-12-27 / Lead Software Engineer (AI) / PW-02
- Branch / commit: `feat/pw-02-auth-workspace` (base `main` `e8d1b8e`).
- Status: `in_review`
- Scope / BR + P IDs: `P01`, `BR-01`, `BR-02`, `BR-11` (actor derivation), `BR-13` (PRIVATE default), `BR-14` (Phase 1 rejects non-owner access), `BR-16` (validation/trace_id/PII-free logs), `D10`, `D15`, `D17`, `D22`, `D23`, `D24`.
- Files and migrations:
  - `pnpm-workspace.yaml` (`allowBuilds: { argon2: true }`), `apps/api/package.json` (`argon2@0.45.3`, `cookie-parser@1.4.7`, `@types/cookie-parser@1.4.10`), `pnpm-lock.yaml`.
  - `packages/contracts/src/index.ts` (auth/workspace DTOs, cookie & header constants).
  - `apps/api/src/common/{config/config.module.ts,errors/*,logging/trace-id.middleware.ts,validation/uuid.ts,auth/*,tenant/workspace-access.guard.ts}`.
  - `apps/api/src/db/migrations/0002-auth-workspace.ts` (`users`, `sessions`, `workspaces`, `workspace_members` + `UNIQUE (workspace_id, id)` + `uq_workspace_single_owner` partial unique index), registered in `data-source.ts` and `app.module.ts` (with `migrationsTableName: 'typeorm_migrations'`).
  - `apps/api/src/modules/auth/*`, `apps/api/src/modules/workspace/*`, `apps/api/src/{app.module.ts,main.ts}`.
  - `apps/web/src/lib/api-client.ts`, `apps/web/src/app/{page.tsx,login/page.tsx,register/page.tsx,workspaces/page.tsx}`.
  - Tests: `apps/api/test/{auth-crypto.spec.ts,auth-workspace.integration.spec.ts,auth-workspace.e2e-spec.ts}`.
  - Next plan: `docs/superpowers/plans/2026-12-27-pw03-areas.md`.
- Commands + actual results:
  - `argon2@0.45.3` native build & Argon2id hash/verify on Node `v26.13.1` ARM64 -> passed (`$argon2id$v=19$m ok: true bad: false`).
  - `pnpm install --frozen-lockfile` -> passed; `pnpm peers check` -> `No peer dependency issues found`; `pnpm audit --audit-level=high` -> `No known vulnerabilities found`.
  - `pnpm lint` -> passed (all 3 packages); `pnpm typecheck` -> passed (all 3 packages).
  - `pnpm db:migrate` -> applied `AuthWorkspace1735261200002`; repeat run -> `No migrations are pending`.
  - `pnpm test` -> passed (`contracts` 1/1, `api` 8/8, `web` 1/1).
  - `pnpm test:integration` -> passed (`auth-workspace.integration.spec.ts` 2/2, `db.integration.spec.ts` 2/2).
  - `pnpm test:e2e` -> passed (`health.e2e-spec.ts` 4/4, `auth-workspace.e2e-spec.ts` 6/6: lifecycle/revoke, rotation/generic 401, weak password/unknown fields, CSRF/Origin rejection, 2-tenant 404 isolation + single active OWNER + If-Match 409 + visibility 403, expiry).
  - `env -u NODE_ENV pnpm build` -> passed (`contracts`, `api`, `web` 6 routes including `/login`, `/register`, `/workspaces`).
- Bugs caught & fixed during PW-02:
  - NestJS 12 `HttpException.errorCode` required `override` modifier in `ApiHttpException`.
  - `AppModule` lacked `migrationsTableName: 'typeorm_migrations'` (mismatch with `data-source.ts`).
  - TypeORM PostgresDriver returns `[rows, rowCount]` tuple for `UPDATE ... RETURNING` in `WorkspaceService.updateAuthorized`.
- Manual QA / screenshots (synthetic): Web UI pages built cleanly; interactive Playwright browser E2E not yet run (to be wired in PW-03/PW-04+).
- Known limitations / unrun checks:
  - `AuthRateLimiter` is in-memory (single-instance Phase 1).
  - `apps/api/test/auth-workspace.e2e-spec.ts` tests `NODE_ENV=test` cookie (`pw_session`, non-Secure); production `__Host-pw_session` + `Secure` cookie verified by unit/code inspection, needs HTTPS staging smoke in `PW-11`.
  - Remote GitHub Actions CI still unrun (no Git remote).
- Decision changes / approver: None (implemented approved `D15`–`D24` and `PW-02` plan).
- Review outcome / next task: `in_review` — STOP before `PW-03`. Next plan ready at `docs/superpowers/plans/2026-12-27-pw03-areas.md`.

### 2026-12-27 / Lead Software Engineer (AI) / PW-02 Review Approval
- Branch / commit: `feat/pw-02-auth-workspace` reviewed and merged to `main`.
- Status: `done` (zero blocking defects).
- Next task: `PW-03` (`in_progress`) on branch `feat/pw-03-areas`.

### 2026-12-27 / Lead Software Engineer (AI) / PW-03
- Branch / commit: `feat/pw-03-areas` (base `main` `bc7ffe8`).
- Status: `in_review`
- Scope / BR + P IDs: `P02`, `BR-02`, `BR-03`, `BR-07`, `BR-16`, `D23`, `D24`.
- Files and migrations:
  - `packages/contracts/src/index.ts` (`AreaKind`, `GeoJsonPoint`, `GeoJsonPolygon`, `GeoJsonMultiPolygon`, `AreaDto`, caps `AREA_MAX_VERTICES=500`, `AREA_MAX_SQM=4_000_000`, `AREA_WARN_SQM=1_000_000`).
  - `apps/api/src/common/validation/geojson.ts` (WGS84 GeoJSON validator, ring closure, finite bounds, vertex cap, 2D strip).
  - `apps/api/src/db/migrations/0003-areas.ts` (`areas` table, composite parent FK `(workspace_id, parent_id)`, `UNIQUE (workspace_id, id)`, `ST_IsValid`/`SRID 4326`/`NOT ST_IsEmpty` check, GiST index), registered in `data-source.ts` and `app.module.ts`.
  - `apps/api/src/modules/areas/{areas.dto.ts,areas.service.ts,areas.controller.ts,areas.module.ts}` (`GET/POST /workspaces/:workspaceId/areas`, `PATCH /workspaces/:workspaceId/areas/:id` with `If-Match` `409`, recursive-CTE cycle prevention, foreign `parentId` `404` anti-enumeration).
  - `apps/web/src/lib/api-client.ts`, `apps/web/src/app/workspaces/page.tsx`, `apps/web/src/app/workspaces/[workspaceId]/areas/page.tsx` (explicit GPS request, accuracy display, denied-GPS manual fallback).
  - Tests: `apps/api/test/{geojson.spec.ts,areas.integration.spec.ts,areas.e2e-spec.ts}`.
  - Next plan: `docs/superpowers/plans/2026-12-27-pw04-map-buildings.md`.
- Commands + actual results:
  - `pnpm install --frozen-lockfile`, `pnpm peers check` (0 issues), `pnpm audit --audit-level=high` (0 vulnerabilities) — **PASS**.
  - `pnpm lint`, `pnpm typecheck` (all 3 packages) — **PASS**.
  - `pnpm db:migrate` applied `Areas1735261200003`; repeat run -> `No migrations are pending` — **PASS**.
  - `pnpm test` (`contracts` 1/1, `api` 11/11, `web` 1/1) — **PASS**.
  - `pnpm test:integration` (`db` 2/2, `auth-workspace` 2/2, `areas` 1/1) — **PASS**.
  - `pnpm test:e2e` (`health` 4/4, `auth-workspace` 6/6, `areas` 4/4) — **PASS**.
  - `env -u NODE_ENV pnpm build` (`contracts`, `api`, `web` including `/workspaces/[workspaceId]/areas`) — **PASS**.
- Manual QA / screenshots (synthetic): Next.js build verified; browser Playwright test for denied-GPS interaction not yet executed.
- Known limitations / unrun checks:
  - Visual polygon drawing on map arrives in `PW-04` (currently GeoJSON textarea + label-only creation + explicit GPS reading).
  - Remote GitHub Actions CI still unrun (no Git remote).
- Decision changes / approver: None (implemented approved `PW-03` plan, `D23`, `D24`).
- Review outcome / next task: `in_review` — STOP before `PW-04`. Next plan ready at `docs/superpowers/plans/2026-12-27-pw04-map-buildings.md`.

### 2026-12-27 / Lead Software Engineer (AI) / PW-03 Review Approval
- Branch / commit: `feat/pw-03-areas` reviewed and merged to `main`.
- Status: `done` (zero blocking defects).
- Next task: `PW-04` (`in_progress`) on branch `feat/pw-04-map-buildings`.

### 2026-12-27 / Lead Software Engineer (AI) / PW-04
- Branch / commit: `feat/pw-04-map-buildings` (base `main` `9d66c61`).
- Status: `in_review`
- Scope / BR + P IDs: `P04`, `BR-02`, `BR-03`, `BR-07`, `BR-16`, `D02`, `D11`, `D19`, `D23`, `D24`, `D26`.
- Files and migrations:
  - `apps/web/package.json` (`maplibre-gl@6.23.1`, `terra-draw@1.42.1`, `terra-draw-maplibre-gl-adapter@1.5.0`), `pnpm-workspace.yaml` (pnpm auto-added `terra-draw@1.42.1` to `minimumReleaseAgeExclude`), `pnpm-lock.yaml`.
  - `packages/contracts/src/index.ts` (building state/classification/method/overlap types, viewport & detail DTOs, caps `VIEWPORT_MAX_SPAN_DEG=0.02`, `VIEWPORT_MAX_BUILDINGS=500`, `BUILDING_MAX_VERTICES=500`).
  - `apps/api/src/common/validation/geojson.ts` (`validatePointGeoJson`, `validateBuildingGeometryForMethod`, `parseAndValidateBbox`).
  - `apps/api/src/db/migrations/0004-buildings.ts` (`buildings` table, `Geometry(Geometry, 4326)`, GiST index, composite `area_id` FK, `overlap_status` seam, method/geometry-type `CHECK`), registered in `data-source.ts` and `app.module.ts`.
  - `apps/api/src/modules/buildings/{buildings.dto.ts,buildings.service.ts,buildings.controller.ts,buildings.module.ts}` (`GET /buildings?bbox=...`, `POST /buildings`, `GET/PATCH /buildings/:id` with `If-Match` `409` and same-ID marker -> polygon upgrade).
  - `apps/web/src/lib/{map-providers.ts,api-client.ts}`, `apps/web/src/components/neighborhood-map.tsx` (dynamic `ssr: false` MapLibre GL JS + Terra Draw, debounced viewport fetch + `AbortController`, visible attribution, WebGL fallback), `apps/web/src/app/workspaces/[workspaceId]/map/page.tsx`, `apps/web/src/app/workspaces/page.tsx`.
  - Tests: `apps/api/test/{buildings-validation.spec.ts,buildings.integration.spec.ts,buildings.e2e-spec.ts}`, `apps/web/test/map-providers.spec.ts`.
  - Next plan: `docs/superpowers/plans/2026-12-27-pw05-discovery.md`.
- Commands + actual results:
  - `pnpm install --frozen-lockfile`, `pnpm peers check` (0 issues), `pnpm audit --audit-level=high` (0 vulnerabilities) — **PASS**.
  - `pnpm lint`, `pnpm typecheck` (all 3 packages) — **PASS**.
  - `pnpm db:migrate` applied `Buildings1735261200004`; repeat run -> `No migrations are pending` — **PASS**.
  - `pnpm test` (`contracts` 1/1, `api` 13/13, `web` 3/3) — **PASS**.
  - `pnpm test:integration` (`6/6`: buildings method/geom check + cross-workspace area FK + GiST index, areas, auth/workspace, PostGIS) — **PASS**.
  - `pnpm test:e2e` (`17/17`: marker/polygon mismatch 422, marker -> polygon same-ID upgrade, `If-Match` 409, bbox cap 422, `>500` `truncated: true`, foreign `areaId`/`buildingId` 404, areas, auth/workspace, health) — **PASS**.
  - `env -u NODE_ENV pnpm build` (`contracts`, `api`, `web` including dynamic `/workspaces/[workspaceId]/map`) — **PASS**.
- Manual QA / screenshots (synthetic): Next.js build verified with `ssr: false` dynamic import; interactive browser Playwright map drawing/mobile 360px QA not yet run.
- Known limitations / unrun checks:
  - Esri satellite toggle requires `NEXT_PUBLIC_ESRI_API_KEY`; gracefully disabled with street-only OpenFreeMap fallback when absent.
  - Default map center uses synthetic non-residential `[110.0, -7.0]`; authorized RT 013 center/coverage still deferred.
  - Remote GitHub Actions CI still unrun (no Git remote).
- Decision changes / approver: Note pnpm v12 added `terra-draw@1.42.1` to `minimumReleaseAgeExclude` in `pnpm-workspace.yaml` (flag for reviewer awareness).
- Review outcome / next task: `in_review` — STOP before `PW-05`. Next plan ready at `docs/superpowers/plans/2026-12-27-pw05-discovery.md`.

### 2026-12-27 / Lead Software Engineer (AI) / PW-04 Review Approval
- Branch / commit: `feat/pw-04-map-buildings` reviewed and merged to `main`.
- Status: `done` (zero blocking defects; `terra-draw@1.42.1` `minimumReleaseAgeExclude` noted).
- Next task: `PW-05` (`in_progress`) on branch `feat/pw-05-discovery`.

### 2026-12-27 / Lead Software Engineer (AI) / PW-05
- Branch / commit: `feat/pw-05-discovery` (base `main` `83d1bf2`).
- Status: `in_review`
- Scope / BR + P IDs: `P03`, `BR-02`, `BR-04`, `BR-05`, `BR-06`, `BR-07`, `BR-16`, `D03`, `D09`, `D20`, `D23`, `D24`.
- Files and migrations:
  - `packages/contracts/src/index.ts` (`DiscoveryJobStatus`, `DiscoveryJobDto`, caps `DISCOVERY_MAX_PAGES=10`, `DISCOVERY_MAX_CANDIDATES=500`, `DISCOVERY_MAX_RETRIES=3`, `DISCOVERY_TIMEOUT_MS=30_000`, `DISCOVERY_LEASE_MS=300_000`).
  - `apps/api/src/db/migrations/0005-discovery.ts` (`building_sources` with `UNIQUE (workspace_id, provider, external_id)` + `discovery_jobs` with `UNIQUE (workspace_id, idempotency_key)` + partial unique index `uq_discovery_active_job_per_area`), registered in `data-source.ts` and `app.module.ts`.
  - `apps/api/src/modules/discovery/{discovery-provider.port.ts,fake-discovery.provider.ts,discovery.service.ts,discovery.controller.ts,discovery.module.ts}` (`FOR UPDATE SKIP LOCKED`, bounded cursor/page/candidate/retry/timeout, `CONTAINED`/`PARTIAL` overlap flag, preserves user edits & `IGNORED` state, sanitized error codes).
  - `apps/web/src/lib/api-client.ts`, `apps/web/src/components/neighborhood-map.tsx` (dashed neutral candidate outline), `apps/web/src/app/workspaces/[workspaceId]/map/page.tsx` (`Temukan Bangunan` button, status/count badge, `Ulangi` retry button, `Parsial` badge in list).
  - Tests: `apps/api/test/{fake-discovery.spec.ts,discovery.integration.spec.ts,discovery.e2e-spec.ts}`.
  - Next plan: `docs/superpowers/plans/2026-12-27-pw06-classification-houses.md`.
- Commands + actual results:
  - `pnpm install --frozen-lockfile`, `pnpm peers check` (0 issues), `pnpm audit --audit-level=high` (0 vulnerabilities) — **PASS**.
  - `pnpm lint`, `pnpm typecheck` (all 3 packages) — **PASS**.
  - `pnpm db:migrate` applied `Discovery1735261200005`; repeat run -> `No migrations are pending` — **PASS**.
  - `pnpm test` (`contracts` 1/1, `api` 14/14, `web` 3/3) — **PASS**.
  - `pnpm test:integration` (`7/7`: discovery partial unique active job + source dedup, buildings, areas, auth/workspace, PostGIS) — **PASS**.
  - `pnpm test:e2e` (`20/20`: no boundary 422, missing idempotency key 400, replay same job, concurrent 409, PARTIAL/CONTAINED, rediscovery dedup & preserves manual edits/IGNORED, sanitized provider error & timeout, retry exhaustion 409, 10-page cap, foreign job 404, buildings/areas/auth/health) — **PASS**.
  - `env -u NODE_ENV pnpm build` (`contracts`, `api`, `web`) — **PASS**.
- Bugs caught & fixed during PW-05:
  - `DiscoveryService.enqueueJob` originally ran replay `SELECT` inside the aborted transaction after `23505` (causing `25P02` -> 500); moved replay lookup outside the rolled-back transaction block.
  - `discovery.e2e-spec.ts` explicitly sets `process.env.NODE_ENV = 'test'` so shell-sourced `.env` (`NODE_ENV=development`) doesn't trigger `setImmediate` auto-run during deterministic tests.
- Known limitations / unrun checks:
  - Uses deterministic `FakeDiscoveryProvider` (`D20`); real Overture Maps regional extract adapter deferred pending authorized RT 013 area and ODbL review (`PW-11`).
  - Remote GitHub Actions CI still unrun (no Git remote).
- Decision changes / approver: None.
- Review outcome / next task: `in_review` — STOP before `PW-06`. Next plan ready at `docs/superpowers/plans/2026-12-27-pw06-classification-houses.md`.

### 2026-12-27 / Lead Software Engineer (AI) / PW-05 Review Approval
- Branch / commit: `feat/pw-05-discovery` (incl. `810ad5e` `pnpm dev` ports `4000`/`4001`) reviewed and merged to `main`.
- Status: `done` (zero blocking defects).
- Next task: `PW-06` (`in_progress`) on branch `feat/pw-06-classification-houses`.

### 2026-12-27 / Lead Software Engineer (AI) / PW-06
- Branch / commit: `feat/pw-06-classification-houses` (base `main` `37fc12a`).
- Status: `in_review`
- Scope / BR + P IDs: `P05`, `BR-06`, `BR-07`, `BR-10`, `BR-16`, `D03`, `D24`.
- Files and migrations:
  - `packages/contracts/src/index.ts` (`OccupancyStatus`, `HouseDto`, optional `houseId` on `BuildingViewportItemDto` & `BuildingDetailDto`).
  - `apps/api/src/db/migrations/0006-houses.ts` (`houses` table with composite `building_id` FK, `UNIQUE (workspace_id, id)`, partial unique index `uq_houses_active_building`, `occupancy_status CHECK`), registered in `data-source.ts` and `app.module.ts`.
  - `apps/api/src/modules/houses/{houses.dto.ts,houses.service.ts,houses.controller.ts,houses.module.ts}` (`GET /houses`, `GET/PATCH /houses/:id` with `If-Match` `409`).
  - `apps/api/src/modules/buildings/{buildings.dto.ts,buildings.service.ts,buildings.controller.ts,buildings.module.ts}` (`POST /buildings/:id/classify`, `/ignore`, `/restore`, `/archive`, atomic single active house on `RESIDENTIAL`, `houseId` joined on viewport & detail).
  - `apps/web/src/lib/api-client.ts`, `apps/web/src/components/building-detail-sheet.tsx`, `apps/web/src/app/workspaces/[workspaceId]/map/page.tsx`.
  - Tests: `apps/api/test/{houses.integration.spec.ts,houses.e2e-spec.ts}`.
  - Next plan: `docs/superpowers/plans/2026-12-27-pw07-households.md`.
- Commands + actual results:
  - `pnpm install --frozen-lockfile`, `pnpm peers check` (0 issues), `pnpm audit --audit-level=high` (0 vulnerabilities) — **PASS**.
  - `pnpm lint`, `pnpm typecheck` (all 3 packages) — **PASS**.
  - `pnpm db:migrate` applied `Houses1735261200006`; repeat run -> `No migrations are pending` — **PASS**.
  - `pnpm test` (`contracts` 1/1, `api` 14/14, `web` 3/3) — **PASS**.
  - `pnpm test:integration` (`8/8`: `uq_houses_active_building`, cross-workspace FK, occupancy check, discovery, buildings, areas, auth/workspace, PostGIS) — **PASS**.
  - `pnpm test:e2e` (`22/22`: `UNKNOWN`/non-residential no house, `RESIDENTIAL` atomic idempotent single house, reclassify blocked 409, ignore/restore + rediscovery preserves `IGNORED`, marker->polygon upgrade preserves `buildingId` & `houseId`, archive soft-deletes, house PATCH `If-Match` 409, foreign `houseId` 404, plus all prior suites) — **PASS**.
  - `env -u NODE_ENV pnpm build` (`contracts`, `api`, `web`) — **PASS**.
- Known limitations / unrun checks:
  - `house_holdings` active-occupancy dependency checks arrive in `PW-07` (`VACANT` conflict & blocking archive/reclassify with active households).
  - Interactive Playwright browser QA and remote GitHub Actions CI remain unrun.
- Decision changes / approver: None.
- Review outcome / next task: `in_review` — STOP before `PW-07`. Next plan ready at `docs/superpowers/plans/2026-12-27-pw07-households.md`.

### 2026-12-27 / Lead Software Engineer (AI) / PW-06 Review Approval
- Branch / commit: `feat/pw-06-classification-houses` (incl. `b4f46d1` MapLibre v6 worker fix) reviewed and merged to `main`.
- Status: `done` (zero blocking defects).
- Next task: `PW-07` (`in_progress`) on branch `feat/pw-07-households`.

### 2026-12-27 / Lead Software Engineer (AI) / PW-07
- Branch / commit: `feat/pw-07-households` (base `main` `e1688db`).
- Status: `in_review`
- Scope / BR + P IDs: `P06`, `P07`, `BR-07`, `BR-08`, `BR-09`, `BR-16`, `D24`.
- Files and migrations:
  - `packages/contracts/src/index.ts` (`HoldingRelation`, `HouseHoldingDto`, `FamilyMemberDto`, `HouseholdDto`).
  - `apps/api/src/db/migrations/0007-households.ts` (enables `btree_gist`; creates `households`, `house_holdings` with `excl_house_holdings_no_overlap` half-open `daterange` GiST exclusion constraint, `uq_house_holdings_active_household`, `idx_house_holdings_house_active`, `chk_house_holdings_dates`, and `family_members` with nullable names & `uq_family_members_single_active_head`), registered in `data-source.ts` and `app.module.ts`.
  - `apps/api/src/modules/households/{households.dto.ts,households.service.ts,households.controller.ts,households.module.ts}` (`GET/POST /houses/:id/households`, `PATCH /households/:id`, `POST /households/:id/end-occupancy`, `POST /households/:id/move`, `GET/POST /households/:id/members`, `PATCH/DELETE /members/:id` soft-archive).
  - `apps/api/src/modules/houses/houses.service.ts` (`PW-OCCUPANCY-VACANT-CONFLICT` `409` when setting `VACANT` with active `house_holdings`).
  - `apps/api/src/modules/buildings/buildings.service.ts` (`PW-ACTIVE-OCCUPANCY-EXISTS` `409` when archiving a building whose linked house has active `house_holdings`).
  - `apps/web/src/lib/api-client.ts`, `apps/web/src/components/households-panel.tsx`, `apps/web/src/components/building-detail-sheet.tsx`.
  - Tests: `apps/api/test/{households.integration.spec.ts,households.e2e-spec.ts}`.
  - Next plan: `docs/superpowers/plans/2026-12-27-pw08-recognition-notes.md`.
- Commands + actual results:
  - `pnpm install --frozen-lockfile`, `pnpm peers check` (0 issues), `pnpm audit --audit-level=high` (0 vulnerabilities) — **PASS**.
  - `pnpm lint`, `pnpm typecheck` (all 3 packages) — **PASS**.
  - `pnpm db:migrate` applied `Households1735261200007`; repeat run -> `No migrations are pending` — **PASS**.
  - `pnpm test` (`contracts` 1/1, `api` 14/14, `web` 3/3) — **PASS**.
  - `pnpm test:integration` (`7 files, 9/9`: `btree_gist` non-overlap exclusion, single active holding, single active head, composite FKs, houses, discovery, buildings, areas, auth/workspace, PostGIS) — **PASS**.
  - `pnpm test:e2e` (`7 files, 24/24`: multiple households, atomic move preserving history, blocks `VACANT` & archive with active occupancy, nullable member names, single active head, soft-archive member, tenant isolation 404, plus all prior suites) — **PASS**.
  - `env -u NODE_ENV pnpm build` (`contracts`, `api`, `web` 6 routes + MapLibre worker copy) — **PASS**.
- Known limitations / unrun checks:
  - Interactive Playwright browser QA and remote GitHub Actions CI remain unrun (no Git remote).
  - Real resident data strictly prohibited; synthetic fixtures only.
- Decision changes / approver: None.
- Review outcome / next task: `in_review` — STOP before `PW-08`. Next plan ready at `docs/superpowers/plans/2026-12-27-pw08-recognition-notes.md`.

### 2026-12-27 / Lead Software Engineer (AI) / PW-07 Review Approval
- Branch / commit: `feat/pw-07-households` (incl. map UX commits `8b2c2e6` default device location, `22f9347` Esri v2 endpoint & custom street style override, `a5d01e9` Next.js root `.env` public map loader) reviewed and merged to `main`.
- Status: `done` (zero blocking defects).
- Checks re-run independently: `pnpm install --frozen-lockfile`, `pnpm peers check`, `pnpm audit --audit-level=high`, `pnpm lint`, `pnpm typecheck`, `pnpm db:migrate` (no pending), `pnpm test` (`contracts` 1/1, `api` 14/14, `web` 9/9), `pnpm test:integration` (9/9), `pnpm test:e2e` (24/24), `env -u NODE_ENV pnpm build` — **all passed**.
- Next task: `PW-08` (`in_progress`) on branch `feat/pw-08-recognition-notes`.

### 2026-12-27 / Lead Software Engineer (AI) / PW-08
- Branch / commit: `feat/pw-08-recognition-notes` (base `main` `9cf74a3`).
- Status: `in_review`
- Scope / BR + P IDs: `P07`, `BR-10`, `BR-11`, `BR-16`, `D05`, `D24`.
- Files and migrations:
  - `packages/contracts/src/index.ts` (`RecognitionStatus`, `HouseRecognitionDto`, `HouseNoteDto`, `RecognitionInsightsDto`, optional actor-scoped `recognition` & `isHome` on `BuildingViewportItemDto` and `BuildingDetailDto`).
  - `apps/api/src/db/migrations/0008-recognition-notes.ts` (`house_notes` with composite FK & non-empty CHECK, `house_recognition` with `UNIQUE (workspace_id, house_id, user_id)` & partial unique index `uq_house_recognition_single_home`), registered in `data-source.ts` and `app.module.ts`.
  - `apps/api/src/modules/recognition-notes/{recognition-notes.dto.ts,recognition-notes.service.ts,recognition-notes.controller.ts,recognition-notes.module.ts}` (`GET/PUT /houses/:id/my-recognition`, `GET/POST /houses/:id/my-notes`, `PATCH/DELETE /my-notes/:id` with `If-Match` `409`, `404` anti-enumeration for foreign authors incl. workspace owner, hard delete on `DELETE`, `GET /insights/recognition?areaId=`).
  - `apps/api/src/modules/buildings/{buildings.controller.ts,buildings.service.ts}` (actor-scoped `recognition` & `isHome` join on viewport & detail using `@CurrentActor()`).
  - `apps/web/src/lib/api-client.ts`, `apps/web/src/components/recognition-notes-panel.tsx`, `apps/web/src/components/building-detail-sheet.tsx`, `apps/web/src/app/workspaces/[workspaceId]/map/page.tsx` (compact insights summary bar + private recognition/notes panel).
  - Tests: `apps/api/test/{recognition-notes.integration.spec.ts,recognition-notes.e2e-spec.ts}`.
  - Next plan: `docs/superpowers/plans/2026-12-27-pw09-photos-search.md`.
- Commands + actual results:
  - `pnpm lint`, `pnpm typecheck` (all 3 packages) — **PASS**.
  - `pnpm db:migrate` applied `RecognitionNotes1735261200008`; repeat run -> `No migrations are pending` — **PASS**.
  - `pnpm test` (`contracts` 1/1, `api` 14/14, `web` 9/9) — **PASS**.
  - `pnpm test:integration` (`8 files, 10/10`: single `is_home` partial index, non-empty note CHECK, cross-workspace FK, workspace OWNER cannot read/edit/delete another author's notes or recognition, owner insights count only own rows, hard delete removes row permanently, plus all prior suites) — **PASS**.
  - `pnpm test:e2e` (`8 files, 25/25`: `0%` empty insights, excludes candidate & archived houses, atomic `isHome` switch, independent `occupancy_status` + `VACANT` `409` conflict, viewport actor-scoped `recognition`/`isHome`, note `If-Match` `409`, cross-tenant `404`, hard delete, plus all prior suites) — **PASS**.
  - `env -u NODE_ENV pnpm build` (`contracts`, `api`, `web` 6 routes) — **PASS**.
- Bugs caught & fixed during PW-08:
  - Initial typecheck flagged `access.userId` on `WorkspaceAccessContext`; switched controllers to existing `@CurrentActor() actor: AuthActor`.
- Known limitations / unrun checks:
  - `PW-08` photo upload & workspace search arrive in `PW-09`.
  - Interactive Playwright browser QA, remote GitHub Actions CI, and valid rotated Esri ArcGIS API key (user side) remain pending.
- Decision changes / approver: None.
- Review outcome / next task: `in_review` — STOP before `PW-09`. Next plan ready at `docs/superpowers/plans/2026-12-27-pw09-photos-search.md`.

### 2026-12-27 / Lead Software Engineer (AI) / PW-08 Review Approval
- Branch / commit: `feat/pw-08-recognition-notes` (`b99b1c8`..`7bbe91e`) reviewed and merged to `main`.
- Status: `done` (zero blocking defects).
- Next task: `PW-09` (`in_progress`) on branch `feat/pw-09-photos-search`.

### 2026-12-27 / Lead Software Engineer (AI) / PW-09
- Branch / commit: `feat/pw-09-photos-search`.
- Status: `in_review`
- Scope / BR + P IDs: `P08`, `P09`, `BR-02`, `BR-11`, `BR-12`, `BR-16`, `D21`, `D23`, `D24`.
- Files and migrations:
  - `apps/api/package.json` (`sharp@0.35.6`, dev `@types/multer@2.3.0`), `pnpm-lock.yaml`, `.gitignore` (`.private-storage/`).
  - `packages/contracts/src/index.ts` (`PhotoContentType`, `MAX_PHOTO_BYTES`, `HousePhotoDto`, `SearchResultKind`, `SearchResultItemDto`, `SearchResponseDto`, `SEARCH_MAX_RESULTS`).
  - `apps/api/src/db/migrations/0009-photos-search.ts` (`house_photos` with composite FK `(workspace_id, house_id)`, `content_type`/`byte_size` CHECKs, `UNIQUE (workspace_id, object_key)`), registered in `data-source.ts` and `app.module.ts`.
  - `apps/api/src/modules/photos/{object-storage.port.ts,local-disk-storage.provider.ts,image-sanitizer.ts,photos.service.ts,photos.controller.ts,photos.module.ts}` (private non-public disk storage — never MinIO; magic-bytes + `sharp` decode/re-encode stripping EXIF/GPS/XMP/IPTC; `POST/GET /houses/:id/photos`, `GET /photos/:photoId/content` with `Cache-Control: private, no-store, max-age=0` & `X-Content-Type-Options: nosniff`, `DELETE /photos/:photoId`).
  - `apps/api/src/modules/search/{search.service.ts,search.controller.ts,search.module.ts}` (`GET /search?q=&areaId=` with wildcard escaping, capped `LIMIT 25`, `house_notes` strictly filtered by `author_user_id = actor.userId` incl. workspace owner).
  - `apps/web/src/lib/api-client.ts`, `apps/web/src/components/photos-panel.tsx`, `apps/web/src/components/building-detail-sheet.tsx`, `apps/web/src/app/workspaces/[workspaceId]/map/page.tsx` (compact search bar focusing map on result tap).
  - Tests: `apps/api/test/{image-sanitizer.spec.ts,photos-search.integration.spec.ts,photos-search.e2e-spec.ts}`.
  - Next plan: `docs/superpowers/plans/2026-12-27-pw10-insights-pwa.md`.
- Commands + actual results:
  - `pnpm install --frozen-lockfile`, `pnpm peers check` (0 issues), `pnpm audit --audit-level=high` (0 vulnerabilities) — **PASS**.
  - `pnpm lint`, `pnpm typecheck` (all 3 packages) — **PASS**.
  - `pnpm db:migrate` applied `PhotosSearch1735261200009`; repeat run -> `No migrations are pending` — **PASS**.
  - `pnpm test` (`contracts` 1/1, `api` 16/16, `web` 9/9) — **PASS**.
  - `pnpm test:integration` (`9 files, 11/11`: `house_photos` CHECKs/unique/FK + `SearchService` never leaks another author's note to owner + wildcard escaping, plus all prior suites) — **PASS**.
  - `pnpm test:e2e` (`9 files, 26/26`: rejects spoofed SVG `.jpg` `422`, rejects `>5 MB` `413`, strips EXIF/GPS verified on served JPEG, private `no-store`/`nosniff` headers, cross-tenant photo `404`, delete -> `404`, scoped search returning centroid `[lon, lat]`, plus all prior suites) — **PASS**.
  - `env -u NODE_ENV pnpm build` (`contracts`, `api`, `web` 6 routes) — **PASS**.
- Known limitations / unrun checks:
  - Local dev/CI uses private filesystem `LocalDiskStorageProvider`; production S3/R2/Garage adapter (`D21`) is gated to `PW-11`.
  - Interactive Playwright browser E2E, remote GitHub Actions CI, and valid rotated `NEXT_PUBLIC_ESRI_API_KEY` remain pending.
- Decision changes / approver: None.
- Review outcome / next task: `in_review` — STOP before `PW-10`. Next plan ready at `docs/superpowers/plans/2026-12-27-pw10-insights-pwa.md`.

### 2026-12-27 / Lead Software Engineer (AI) / PW-09 Review Approval
- Branch / commit: `feat/pw-09-photos-search` (`f007bd2`..`71b886b`) reviewed and merged to `main`.
- Status: `done` (zero blocking defects).
- Next task: `PW-10` (`in_progress`) on branch `feat/pw-10-insights-pwa`.

### 2026-12-27 / Lead Software Engineer (AI) / PW-10
- Branch / commit: `feat/pw-10-insights-pwa`.
- Status: `in_review`
- Scope / BR + P IDs: `P10`, `P11`, `BR-02`, `BR-10`, `BR-11`, `BR-16`, `D26`.
- Files and migrations:
  - No new DB migration required (uses `0001`–`0009`).
  - `packages/contracts/src/index.ts` (`InsightsSummaryDto`).
  - `apps/api/src/modules/recognition-notes/{recognition-notes.service.ts,recognition-notes.controller.ts}` (`GET /workspaces/:workspaceId/insights/summary?areaId=`, strictly excluding `CANDIDATE`, `IGNORED`, and archived houses/buildings from registered counts and denominator; separate `candidateCount`; active households count; actor-scoped recognition).
  - `apps/web/src/app/manifest.ts`, `apps/web/public/icons/{icon-192.svg,icon-512.svg}`, `apps/web/public/sw.js` (strict static-shell allowlist only — never caches `/api/`, authenticated pages, photos, or personal data), `eslint.config.mjs` (ignore `sw.js`).
  - `apps/web/src/components/pwa-shell.tsx`, `apps/web/src/app/layout.tsx`, `apps/web/src/app/globals.css` (production SW registration, accessible offline warning banner, `focus-visible` outline polish).
  - `apps/web/src/lib/api-client.ts`, `apps/web/src/app/workspaces/[workspaceId]/insights/page.tsx`, `apps/web/src/app/workspaces/page.tsx`, `apps/web/src/app/workspaces/[workspaceId]/map/page.tsx`.
  - Tests: `apps/web/test/sw-policy.spec.ts`, `apps/api/test/insights.e2e-spec.ts`.
  - Next plan: `docs/superpowers/plans/2026-12-27-pw11-release-gate.md`.
- Commands + actual results:
  - `pnpm install --frozen-lockfile`, `pnpm peers check` (0 issues), `pnpm audit --audit-level=high` (0 vulnerabilities) — **PASS**.
  - `pnpm lint`, `pnpm typecheck` (all 3 packages) — **PASS**.
  - `pnpm db:migrate` (×2) -> `No migrations are pending` — **PASS**.
  - `pnpm test` (`contracts` 1/1, `api` 16/16, `web` 11/11 incl. `sw-policy.spec.ts`) — **PASS**.
  - `pnpm test:integration` (`9 files, 11/11`) — **PASS**.
  - `pnpm test:e2e` (`10 files, 27/27` incl. `insights.e2e-spec.ts`: `0%` empty, excludes `CANDIDATE`/`IGNORED`/archived, counts active households, cross-tenant `404`) — **PASS**.
  - `env -u NODE_ENV pnpm build` (`contracts`, `api`, `web` incl. `/manifest.webmanifest` & `/workspaces/[workspaceId]/insights`) — **PASS**.
- Known limitations / unrun checks:
  - Phase 1 Release Gate (`PW-11`) pending items: Playwright interactive browser E2E, remote GitHub Actions CI, rotated valid `NEXT_PUBLIC_ESRI_API_KEY`, authorized RT 013 area + Overture Maps extract, production S3/R2/Garage adapter (`D21`), final prod tile host/hosting/email, backup/restore drill, HTTPS staging smoke, UU PDP & ODbL legal review.
- Decision changes / approver: None.
- Review outcome / next task: `in_review` — STOP before `PW-11`. Next plan ready at `docs/superpowers/plans/2026-12-27-pw11-release-gate.md`.

### 2026-12-27 / Lead Software Engineer (AI) / PW-10 Review Approval
- Branch / commit: `feat/pw-10-insights-pwa` (`fd68d18`..`d538fff`) reviewed and merged to `main`.
- Status: `done` (zero blocking defects).
- Next task: `PW-11` (`in_progress`) on branch `feat/pw-11-release-gate`.

### 2026-12-27 / Lead Software Engineer (AI) / PW-11 Phase 1 Release Gate Audit
- Branch / commit: `feat/pw-11-release-gate` (base `main` `248f984`).
- Status: `blocked` (automated/local/security/backup checks **PASS**; external PO/staging/legal gates remain open — no production deploy executed).
- Scope / BR + P IDs: `P01`–`P11`, `BR-01`–`BR-17`, `D11`, `D19`–`D26`.
- Files created: `docs/RELEASE_GATE_PHASE1.md`.
- Verified evidence:
  - `pnpm install --frozen-lockfile`, `pnpm peers check` (0 issues), `pnpm audit --audit-level=high` (0 vulnerabilities) — **PASS**.
  - `pnpm lint`, `pnpm typecheck`, `pnpm db:migrate` (×2: `No migrations are pending`) — **PASS**.
  - `pnpm test` (`contracts` 1/1, `api` 16/16, `web` 11/11), `pnpm test:integration` (9 files, 11/11), `pnpm test:e2e` (10 files, 27/27), `env -u NODE_ENV pnpm build` — **PASS**.
  - Local `pg_dump`/`pg_restore` drill into isolated `petawarga_restore_drill`: dump `60216` bytes (`2s`), restore (`1s`), verified `postgis=3.7`, `migrations=9`, all `17` tables intact, drill DB & dump cleaned up — **PASS**.
  - Security audit: no tracked `.env` or secret patterns in git, Argon2id, `httpOnly`/`sameSite: 'lax'`/`secure` & `__Host-pw_session` in prod, `CsrfGuard`, `Cache-Control: private, no-store, max-age=0` & `X-Content-Type-Options: nosniff`, `author_user_id` strictly enforced in `recognition-notes` & `search`, zero `console.log` in `apps/api/src`, static-only `sw.js` — **PASS**.
  - Esri ArcGIS v2 live key check: `HTTP 200` (key never printed).
  - Overture Maps STAC root: latest release `2026-12-16.0`.
- Blocking external gates (must be resolved by Product Owner before Go-Live):
  - Remote Git repo + GitHub Actions CI run, Playwright interactive mobile browser QA (`D26`), authorized RT 013 bounding box & Overture Maps real extract, prod street tile host / S3-R2-Garage storage adapter (`D21`) / hosting / email / scheduled backup, HTTPS staging smoke (`__Host-pw_session` + Redis rate limiter), UU PDP & ODbL legal sign-off (`D25`), confirm old pasted Esri key revoked.
- Review outcome / next task: `blocked` — STOP for Product Owner review & sign-off before any production deployment or Phase 2 (`PW-12`).

### 2026-12-27 / Lead Software Engineer (AI) / PW-11 Personal POC Readiness (`D27`–`D30`)
- Branch / commit: `feat/pw-11-poc-readiness` (base `main` `6b8b59e`).
- Status: `in_review` (Personal POC scope ready; public/production/multi-user rollout still gated on remote CI, real RT 013 Overture extract, prod Protomaps/R2/TLS/email hosting, HTTPS staging smoke, and formal UU PDP/ODbL legal review).
- Files added/updated:
  - `apps/web/src/app/privacy/page.tsx` + links on `/login`, `/register`, `/workspaces` (`D30` internal privacy notice).
  - `apps/api/package.json` (`@aws-sdk/client-s3@3.1197.0`), `apps/api/src/modules/photos/{s3-storage.provider.ts,photos.module.ts}`, `.env.example`, `apps/api/test/s3-storage.spec.ts` (private S3/Cloudflare R2 adapter seam behind `PHOTO_STORAGE_BACKEND=s3`, never MinIO per `D21`/`D28`).
  - `apps/web/package.json` (`@playwright/test@1.66.1`, `test:e2e:ui`), `apps/web/playwright.config.ts`, `apps/web/e2e/phase1-smoke.spec.ts`, `.gitignore` (`test-results/`, `playwright-report/`).
- Commands + actual results:
  - `pnpm peers check` (0 issues), `pnpm audit --audit-level=high` (0 vulnerabilities) — **PASS**.
  - `pnpm lint`, `pnpm typecheck`, `pnpm db:migrate` (`No migrations are pending`) — **PASS**.
  - `pnpm test` (`contracts` 1/1, `api` 18/18 incl. `s3-storage.spec.ts`, `web` 11/11) — **PASS**.
  - `pnpm test:integration` (`9 files, 11/11`), `pnpm test:e2e` (`10 files, 27/27`) — **PASS**.
  - `pnpm --filter @petawarga/web test:e2e:ui` (`360px` mobile Chromium: `/manifest.webmanifest`, `/sw.js`, `/privacy`, `/register` -> `/workspaces` -> `/areas` -> `/insights` `0%` -> `/map` search/list fallback -> offline banner) — **PASS (`2.1s`)**.
  - `env -u NODE_ENV pnpm build` (`contracts`, `api`, `web` incl. `/privacy`) — **PASS**.
  - Local synthetic Playwright DB rows cleaned up (`DELETE 2`, `DELETE 3`).
- Review outcome / next task: `in_review` — STOP for final Product Owner sign-off on Personal POC (`PW-11`).

### 2026-12-27 / Lead Software Engineer (AI) / Design System v0.1 + P1 Refactor
- Branch / commit: `feat/pw-11-poc-readiness` (design pack committed separately at `858f751`; API P1 refactor at `549e040`).
- Status: `in_review`
- Scope:
  - Applied `docs/design/` (`DESIGN_SYSTEM.md`, `tokens.css`, `design-tokens.json`, `COMPONENT_SPEC.md`, `SCREEN_SPEC.md`, `UI_QA_CHECKLIST.md`) and appended `Frontend design contract` to `AGENTS.md`.
  - Installed `lucide-react@1.96.0` (0 peer issues, 0 high vulnerabilities).
  - API P1 refactor: fixed `HouseholdsService.listByHouse` N+1 (batched `ANY($2::uuid[])`), added shared `common/db/pg-helpers.ts`, `common/tenant/tenant-lookups.ts`, `common/validation/uuid.ts` (`assertUuid`/`assertIfMatch`), injected `APP_CONFIG` in `PhotosModule`/`LocalDiskStorageProvider`, added single-query `GET /workspaces/:workspaceId/people`.
  - Web: semantic Tailwind v4 tokens (`globals.css`, light + dark), `Inter` (`next/font/google`), `MAP_STATUS_COLORS` (`lib/design-tokens.ts`), DRY `apiRequest<T>` in `lib/api-client.ts`, UI primitives (`ui/{button,badge,async-state}.tsx`), responsive `AppShell` (`172px` desktop / `60px` compact `621–790px` / horizontal mobile `≤620px`), dominant `/map` + right detail panel (`next/dynamic` `BuildingDetailSheet`, `Promise.all` initial load), parallelized `BuildingDetailSheet` fetches directly from `building.houseId`, and added `/houses` (`S04`), `/people` (`S05`), `/settings` (`S07`, Phase 1 `PRIVATE`-only locked).
- Verified evidence:
  - `pnpm lint`, `pnpm typecheck`, `pnpm test` (`contracts` 1/1, `api` 18/18, `web` 12/12), `pnpm --filter @petawarga/api test:integration` (`11/11`), `pnpm --filter @petawarga/api test:e2e` (`27/27`), `env -u NODE_ENV pnpm build` (`12` routes incl. `/houses`, `/people`, `/settings`) — **PASS**.
  - Playwright `UI_QA_CHECKLIST` smoke (`apps/web/e2e/phase1-smoke.spec.ts`): `/privacy`, `/manifest.webmanifest`, `/sw.js`, `/register` -> `/workspaces` -> `/areas` -> `/houses` -> `/people` -> `/settings` (Phase 1 lock) -> `/insights` (`0%`) -> `/map` (search, legend, list fallback, **0px horizontal overflow across `320`, `360`, `390`, `768`, `1024`, `1440`px**), offline banner — **PASS (`4.0s`)**. Synthetic DB rows deleted.
- Intentional design deviations (`AGENT_HANDOFF.md`):
  - `isHome` kept strictly separate from `recognition` (`BR-10`), never folded into a status enum.
  - `SHARED`/`COMMUNITY` settings options shown disabled (`"Tersedia pada tahap berikutnya."`) in Phase 1 (`BR-14`).
  - Uses MapLibre GL + real API contracts (never prototype mock Canvas/data).
- Unchecked / deferred UI QA items:
  - Visual screenshot diff against `prototype.html` in both dark & light themes, 200% zoom manual check, and live satellite imagery contrast check require manual browser review.
- Review outcome / next task: `in_review` — STOP for Product Owner sign-off before merging `feat/pw-11-poc-readiness` into `main` or starting Phase 2 (`PW-12`).

### 2026-12-27 / Lead Software Engineer (AI) / PW-11 UX, Overture Adapter, Non-Residential Expansion & Gate Path B
- Branch / commit: `feat/pw-11-poc-readiness` (`572ed74`..`9fd81e1` + doc sync) -> ready to merge into `main` and push to `https://github.com/sabbana/petawarga` per PO instruction (`D32`).
- Status: `blocked` (code, local automation, security scan, and PG18 `0010` backup/restore drill **PASS**; external Phase 1 gates remain open — NO Phase 2 `PW-12` coding or production deploy until closed).
- Key additions since `f507b06`:
  - `572ed74`: widened `/map` right detail sidebar (`340px`/`380px`) and stacked controls vertically.
  - `5cfef02`, `822bd5d`, `3cec6eb`: redesigned `/`, `/login`, `/register` (interactive isometric village scene), custom vector `BrandLogo` + PWA icons, redesigned `/workspaces` (schematic map thumbnail + Create Workspace modal).
  - `5e3bb9b`: reusable `ConfirmationDialog` (`AlertDialog` semantics, 4 tones) replacing all `5` `window.confirm` calls.
  - `e11356f`: real pure-JS **Overture Maps STAC + GeoParquet** discovery adapter (`hyparquet@1.35.3`, `hyparquet-compressors@1.1.5`, default `DISCOVERY_PROVIDER=fake` in CI) + map UI auto-polling; live synthetic Monas bbox verified `21` footprints (`2026-12-16.0:v1`) in `10.7s` (`0ms` warm repeat).
  - `af3cec3`, `0a6a914`: `48` custom `2x` Retina vector map pin/badge sprites by building type (`BR-10` recognition colors preserved for `RESIDENTIAL`) + `BUILDING_FOCUS_ZOOM = 19`.
  - `b0fa05d`, `b80dd32` (`D31`): migration `0010-building-profiles.ts` (`building_profiles`, building-level `building_id` backfill on `house_notes`/`house_photos`), contextual non-residential forms, separate `buildingTypeCounts` in `/insights/summary`, safe `PW-RECLASSIFY-CONFIRM-REQUIRED` flow for empty `RESIDENTIAL` houses.
  - `9fd81e1`: reusable bottom-right `ToastProvider` (`useToast()`) across map, areas, workspaces, and detail panels; moved Next.js dev indicator to `bottom-left`.
- Verified evidence:
  - `pnpm install --frozen-lockfile --ignore-scripts`, `pnpm peers check` (0 issues), `pnpm audit --audit-level=high` (0 vulnerabilities) — **PASS**.
  - Secret scan (`git ls-files` + `git grep`): no `.env`, no `.private-storage/`, no secret patterns — **PASS**.
  - `pg_dump`/`pg_restore` drill (PostgreSQL `18.7`, PostGIS `3.7`): `68 KB` dump, `10` migrations, `18` tables incl. `building_profiles`, drill DB & dump deleted — **PASS**.
  - `contracts` build, `api` (`db:migrate` ×2, `lint`, `typecheck`, unit `27/27`, integration `11/11`, E2E `29/29`, `build`), `web` (`lint`, `typecheck`, unit `20/20`, `build`, Playwright `360px` `1/1` in `3.9s`) — **PASS**.
- Remaining external Phase 1 gates (`D32`, blocking `PW-12`):
  - Verify remote GitHub Actions CI run on `https://github.com/sabbana/petawarga`.
  - Provision HTTPS staging domain, TLS, email provider, self-hosted Protomaps PMTiles, private R2/S3 bucket + scheduled backups, multi-instance rate limiter.
  - Verify authorized RT 013 bounding box & real Overture Maps footprint coverage (+ per-feature `sources` attribution check).
  - Complete formal legal sign-off on UU PDP (Law 27/2022) & OSM ODbL Share-Alike (`D30`).

### 2026-12-27 / Lead Software Engineer (AI) / PW-12 Shared Workspace & Invitation Lifecycle
- Branch / commit: `feat/pw-12-shared-invitations` (base `main` `e80e4c9`).
- Status: `in_review` (STOP before `PW-13` — external Phase 1 production/RT 013/legal sign-off gates remain OPEN per `D33`).
- Scope / BR + P IDs: `P12`, `BR-01`, `BR-02`, `BR-11` (actor-only preserved in `SHARED`), `BR-13` (`PRIVATE` <-> `SHARED`, `COMMUNITY` still locked `403`), `BR-14` (roles, hashed expiring single-use invitations, immediate revoke incl. media, downgrade revokes all & never auto-restores), `BR-16`, `D33`.
- Files and migrations:
  - `packages/contracts/src/index.ts` (`WorkspaceMemberDto`, `WorkspaceInvitationDto`, `CreateInvitationResponseDto`, `AcceptInvitationResponseDto`, `AuditEventDto`, TTL caps `72h`/`168h`).
  - `apps/api/src/db/migrations/0011-shared-invitations.ts` (`workspace_invitations`, `audit_events`), registered in `data-source.ts` and `app.module.ts`.
  - `apps/api/src/common/tenant/workspace-roles.guard.ts` (`@RequireWorkspaceRoles`, `WorkspaceRolesGuard`).
  - `apps/api/src/modules/workspace/{workspace.dto.ts,workspace.service.ts,workspace.controller.ts,invitations.controller.ts,workspace.module.ts}` (`GET/PATCH/DELETE /workspaces/:workspaceId/memberships`, `POST/GET/revoke /workspaces/:workspaceId/invitations`, `POST /invitations/accept`, `GET /workspaces/:workspaceId/audit-events`, atomic `SHARED -> PRIVATE` downgrade revoke).
  - Enforced `WorkspaceRolesGuard` (`OWNER`, `ADMIN`, `EDITOR`; `VIEWER` strictly read-only `403`) on mutating routes in `areas`, `buildings`, `discovery`, `houses`, `households`, and `photos` controllers.
  - Web UI: `apps/web/src/lib/api-client.ts`, `apps/web/src/app/workspaces/[workspaceId]/settings/page.tsx` (visibility toggle with downgrade warning modal, invitations, members, audit log), `apps/web/src/app/invitations/accept/page.tsx`.
  - Tests: `apps/api/test/invitations.e2e-spec.ts` + updated Phase 2 `COMMUNITY -> 403` assertion in `apps/api/test/auth-workspace.e2e-spec.ts`.
- Verified evidence:
  - `pnpm install --frozen-lockfile --ignore-scripts`, `pnpm peers check` (`0` issues), `pnpm audit --audit-level=high` (`0` vulnerabilities) — **PASS**.
  - `pnpm --filter @petawarga/contracts build` — **PASS**.
  - `pnpm --filter @petawarga/api db:migrate` (`×2`: `SharedInvitations1735261200011` applied, repeat `No migrations are pending`) — **PASS**.
  - `pnpm --filter @petawarga/api lint`, `typecheck`, `test` (`9` files, `27/27`), `test:integration` (`9` files, `11/11`), `test:e2e` (`12` files, `30/30`), `build` — **PASS**.
  - `pnpm --filter @petawarga/web lint`, `typecheck`, `test` (`8` files, `20/20`), `build` (`10` static + `6` dynamic routes incl. `/invitations/accept`) — **PASS**.
- Known limitations / unrun checks:
  - Granular field-level & per-record sharing policy arrives in **`PW-13`** — keep `PW-12` strictly on **synthetic fixtures** until `PW-13` + formal UU PDP/ODbL legal review (`D30`, `D33`) are completed.
  - Interactive Playwright multi-user browser flow for `/settings` & `/invitations/accept` not yet added (covered by API E2E).
- Review outcome / next task: `in_review` — STOP for review before merging `feat/pw-12-shared-invitations` and starting **`PW-13` — Field + per-record policy and audit**.

### 2026-12-27 / Lead Software Engineer (AI) / PW-13 Field + Per-Record Sharing Policy & Audit
- Branch / commit: `feat/pw-13-sharing-policy` (base `main` `4e451af`).
- Status: `in_review` (STOP before `PW-14` — external Phase 1/2 production, RT 013, and legal sign-off gates remain OPEN per `D30`/`D32`/`D33`).
- Scope / BR + P IDs: `P12`, `BR-02`, `BR-11` (private notes/recognition/is_home never shareable), `BR-13` (default deny, policy AND active per-record grant conjunction), `BR-14` (immediate revoke, zero count/search/media oracle leak), `BR-16` (If-Match versioned policy, zero consent payload in `audit_events`).
- Files and migrations:
  - `packages/contracts/src/index.ts` (`SharingCategory`, `SHARING_CATEGORIES`, `SharingRecordType`, `WorkspaceSharingPolicyDto`, `SharingGrantDto`).
  - `apps/api/src/db/migrations/0012-sharing-policy.ts` (`workspace_sharing_policies`, `sharing_grants`, `uq_sharing_grants_active`, `idx_sharing_grants_workspace_lookup`), registered in `data-source.ts` and `app.module.ts`.
  - `apps/api/src/modules/sharing-policy/{sharing-policy.dto.ts,sharing-policy.service.ts,sharing-policy.controller.ts,sharing-policy.module.ts}` (`@Global()`, default deny `allowedCategories: []`, `version: 0`, `If-Match` incl. `"0"` initial version, `grantedRecordExistsSql`, audit events without `authorizationBasis`).
  - Enforced `SharingPolicyService` at PostgreSQL query level (zero N+1) across `buildings` (`listViewport`, `getOne`, `getProfile`), `houses` (`list`, `getOne`), `households` (`listByHouse`, `listMembers`, `listPeople`), `photos` (`listByHouse`, `listByBuilding`, `getContent`), `search` (`HOUSE`/`BUILDING`/`HOUSEHOLD`/`MEMBER` gated; `NOTE` strictly author-only), and `recognition-notes` (`getRecognitionInsights`, `getInsightsSummary`).
  - Web UI: `apps/web/src/lib/api-client.ts`, `apps/web/src/components/sharing-consent-panel.tsx`, `apps/web/src/components/building-detail-sheet.tsx`, `apps/web/src/app/workspaces/[workspaceId]/map/page.tsx`, `apps/web/src/app/workspaces/[workspaceId]/settings/page.tsx` (**Kebijakan berbagi per kategori** + **Persetujuan berbagi per data** + revoke `ConfirmationDialog`).
  - Tests: `apps/api/test/sharing-policy.e2e-spec.ts` (new), updated `apps/api/test/invitations.e2e-spec.ts` (photo `404` -> `PHOTOS` policy + `PHOTO` grant -> `200` -> member revoke `404`), updated constructors in `recognition-notes.integration.spec.ts` and `photos-search.integration.spec.ts`.
- Bugs caught & fixed during PW-13:
  - `parseQuotedIfMatch` required `>= 1`, blocking initial default-deny `If-Match: "0"` on `PUT /sharing-policy`; allowed `"0"` strictly on `updatePolicy`.
  - `HouseholdsService` duplicate `type` modifier in `import type` statement fixed.
  - `BuildingDetailSheet` passed `string | null | undefined` to `SharingConsentPanel.houseId` (`?? null`).
- Verified evidence:
  - `pnpm install --frozen-lockfile --ignore-scripts`, `pnpm peers check` (`0` issues), `pnpm audit --audit-level=high` (`0` vulnerabilities) — **PASS**.
  - `pnpm --filter @petawarga/contracts build` — **PASS**.
  - `pnpm --filter @petawarga/api db:migrate` (`×2`: `12` migrations loaded, repeat `No migrations are pending`) — **PASS**.
  - `pnpm --filter @petawarga/api lint`, `typecheck`, `test` (`9` files, `27/27`), `test:integration` (`9` files, `11/11`), `test:e2e` (`13` files, `31/31` with `DISCOVERY_PROVIDER=fake`), `build` — **PASS**.
  - `pnpm --filter @petawarga/web lint`, `typecheck`, `test` (`8` files, `20/20`), `build` (`10` static + `6` dynamic routes), `test:e2e:ui` (Playwright `360px` smoke `1/1` in `5.0s`) — **PASS**.
- Manual QA / screenshots (synthetic fixtures, `0` console/page errors, `0px` horizontal overflow):
  - All 12 realized pages captured at `1280×860` (+ `360px` mobile captures for `/map` & `/settings`) in `.../scratch/pw13-pages/`; visually inspected via `read_file`. Synthetic `pw-e2e-%@example.test` DB rows deleted (`DELETE 6`).
- Known limitations / unrun checks:
  - `SharingConsentPanel` on `/map` currently covers `BUILDING_GEOMETRY` & `HOUSE_DETAILS` records; UI panels for creating `HOUSEHOLD`/`FAMILY_MEMBER`/`PHOTO` per-record grants directly from their rows can be refined in `PW-14` polish (API already supports all 5 categories).
  - External Phase 1/2 gates (`D30`, `D32`, `D33`: remote GitHub Actions CI, HTTPS staging, RT 013 Overture check, prod storage/tiles/email/backups, formal UU PDP & ODbL legal sign-off) remain **OPEN**.
- Review outcome / next task: `in_review` — STOP for review before merging `feat/pw-13-sharing-policy` and starting **`PW-14` — Phase 2 release gate**.

### 2026-12-27 / Lead Software Engineer (AI) / Sidebar Navigation UI/UX Enhancement (AppShell)
- Branch / commit: `feat/pw-13-sharing-policy` (on top of `b1d35c0`, per explicit PO request).
- Status: `in_review` (bundled with `feat/pw-13-sharing-policy`).
- Files changed:
  - `apps/web/src/components/layout/app-shell.tsx`: widened desktop sidebar `172px` → **`228px`** and compact tablet rail `60px` → **`68px`**; switched desktop/tablet rail to **`fixed inset-y-0 left-0`** (with matching content left padding) because `overflow-x: hidden` on `html/body` prevented `position: sticky` from anchoring during scroll; added active workspace context card (real workspace name, `Pribadi`/`Berbagi` pill, role, quick switch link to `/workspaces`); grouped navigation into **`Eksplorasi`** (`Peta`, `Rumah`, `Warga`, `Progres`) and **`Ruang Kerja`** (`Area & Batas`, `Pengaturan`) with left accent indicator bar; renamed misleading footer `"Privat"` label to **`Privasi & Data`** (`ShieldCheck`) and **`Semua ruang kerja`**; updated mobile header (`≤620px`) to show accurate workspace visibility pill and included `Area & Batas` in horizontal scrollable nav (`min-h-[44px]` touch targets).
  - `apps/web/src/app/workspaces/[workspaceId]/settings/page.tsx` and `apps/web/src/app/workspaces/[workspaceId]/map/page.tsx`: pass preloaded `workspace` prop to `AppShell` (zero extra fetch, live pill sync on visibility toggle).
- Intentional design deviation (`docs/design/SCREEN_SPEC.md`): Desktop sidebar widened from `172px` to `228px` (compact `60px` → `68px`), fixed full-height rail, direct `Area & Batas` entry, and active workspace context card per explicit Product Owner request.
- Bug caught & fixed during visual QA: `position: sticky` scrolled off-screen under `html, body { overflow-x: hidden }` — fixed with `position: fixed` + matching `pl-[68px]` / `pl-[228px]`, confirmed visually via scrolled Playwright screenshot.
- Verified evidence:
  - `pnpm --filter @petawarga/web lint`, `typecheck`, `test` (`8` files, `20/20`), `build` (`10` static + `6` dynamic routes), `test:e2e:ui` Playwright smoke (`1/1` in `3.6s`) — **PASS**.
  - Playwright screenshots (`.../scratch/sidebar-qa/`): desktop `1280px` light (`/map`, `/settings`, `/settings` scrolled fixed, `/areas`), desktop `1280px` dark (`/settings`), tablet `768px` compact rail, mobile `360px` horizontal header — **`0` errors**, **`0px` horizontal overflow** across `320`, `360`, `390`, `768`, `1024`, `1440`px, measured sidebar width `228px`. Synthetic DB rows cleaned (`DELETE 2`).

### 2026-12-27 / Lead Software Engineer (AI) / Typography Upgrade — Geist & Geist Mono
- Branch / commit: `feat/pw-13-sharing-policy` (on top of `5c3d9bd`, explicitly approved by Product Owner via Q&A).
- Status: `in_review` (bundled with `feat/pw-13-sharing-policy`).
- Decision change / approver: Product Owner explicitly approved switching typography from **`Inter`** to **`Geist`** (plus **`Geist Mono`** for audit codes, tokens, and coordinates) in `docs/design/DESIGN_SYSTEM.md`.
- Files changed:
  - `apps/web/src/app/layout.tsx`: replaced `Inter` with `Geist` (`--font-geist`) and `Geist_Mono` (`--font-geist-mono`) via `next/font/google` (zero new packages).
  - `apps/web/src/app/globals.css`: wired `--font-sans` & `--font-mono`, enabled `line-height: 1.5`, `text-rendering: optimizeLegibility`, `kern`/`liga` OpenType features, and `-0.02em` tracking on `h1`/`h2`.
  - `docs/design/DESIGN_SYSTEM.md`: documented approved PO update from `Inter` to `Geist` + `Geist Mono`.
- Verified evidence:
  - `pnpm --filter @petawarga/web lint`, `typecheck`, `test` (`8` files, `20/20`), `build` (`10` static + `6` dynamic routes), `test:e2e:ui` Playwright smoke (`1/1` in `4.2s`) — **PASS**.
  - Chromium `document.fonts` + `getComputedStyle` check: loaded `Geist (100 900)`, `bodyFontFamily: Geist, ...`, `MONO FONT: "Geist Mono", ...`, `h1LetterSpacing: -0.92px`, **`0px` overflow** across `320 / 360 / 390 / 768 / 1024 / 1440px`, **`0` errors**.
  - Screenshots visually inspected (`.../scratch/geist-qa/`): `/`, `/login`, `/workspaces`, `/map`, `/settings` (desktop + `360px` mobile). Synthetic DB rows cleaned (`DELETE 2`).

### 2026-12-27 / Lead Software Engineer (AI) / Sidebar Active Menu Pill Style
- Branch / commit: `feat/pw-13-sharing-policy` (on top of `8511996`, per explicit PO visual reference).
- Status: `in_review` (bundled with `feat/pw-13-sharing-policy`).
- Files changed:
  - `apps/web/src/components/layout/app-shell.tsx`: replaced left vertical active bar with double-outline rounded capsule pill (`rounded-[12px] border-accent/60 bg-accent-surface ring-[3px] ring-focus-ring/25`, `text-foreground font-semibold`, accent icon, right-aligned circular dot indicator; harmonized with PetaWarga light/dark semantic tokens; `border-transparent` on inactive items for zero layout shift). Updated mobile horizontal nav pill (`rounded-[10px]`, `ring-2`, inline dot, `py-2` so ring halo never clips).
- Verified evidence:
  - `pnpm --filter @petawarga/web lint`, `typecheck`, `test` (`8` files, `20/20`), `build` (`10` static + `6` dynamic routes), `test:e2e:ui` (`1/1` in `3.5s`) — **PASS**.
  - Playwright screenshots visually inspected (`.../scratch/sidebar-qa/`): desktop `1280px` light (`/map`, `/settings`), desktop `1280px` dark (`/settings`), tablet `768px` compact rail, mobile `360px` — **`0px` overflow** across `320 / 360 / 390 / 768 / 1024 / 1440px`, **`0` errors**. Synthetic DB rows cleaned (`DELETE 2`).

### 2026-12-27 / Lead Software Engineer (AI) / Persistent Workspace Layout & Smooth Workspace Card
- Branch / commit: `feat/pw-13-sharing-policy` (on top of `7c02125`, per explicit PO UX feedback).
- Status: `in_review` (bundled with `feat/pw-13-sharing-policy`).
- Root cause: `<AppShell>` was mounted inside each individual route `page.tsx`, so every menu click unmounted the sidebar, reset workspace state, flashed `"Memuat ruang kerja..."`, and jumped in height.
- Files changed:
  - Added `apps/web/src/components/layout/workspace-context.tsx` (`WorkspaceProvider`, `useWorkspaceContext`) fetching `listWorkspaces()` once per `workspaceId` and sharing state across routes.
  - Added `apps/web/src/app/workspaces/[workspaceId]/layout.tsx` keeping `<AppShell>` permanently mounted across `/map`, `/houses`, `/people`, `/insights`, `/areas`, and `/settings` (`fullBleed` auto-applied on `/map`).
  - Updated `apps/web/src/components/layout/app-shell.tsx`: removed duplicate per-mount `listWorkspaces()` effect and added a fixed-height (`min-h-[68px]`) shimmer skeleton only on cold initial load (zero text flash, zero vertical layout shift).
  - Removed duplicate `<AppShell>` wrappers from `map`, `houses`, `people`, `insights`, `areas`, and `settings` pages; `map` reads workspace from context (no extra fetch) and `settings` syncs visibility changes back via `workspaceCtx?.setWorkspace(updated)`.
- Verified evidence:
  - `pnpm --filter @petawarga/web lint`, `typecheck`, `test` (`8` files, `20/20`), `build` (`10` static + `6` dynamic routes), `test:e2e:ui` (`1/1` in `3.7s`) — **PASS**.
  - Live Playwright DOM-identity test across all 6 route clicks (`Rumah` → `Warga` → `Progres` → `Area & Batas` → `Pengaturan` → `Peta`): **`same: true, hasName: true`** on **6/6 transitions** (sidebar & workspace card never unmount or reload). Synthetic DB rows cleaned (`DELETE 3`).

### 2026-12-27 / Lead Software Engineer (AI) / Application Theme Selector (5 Palettes + Light/Dark/System) & Bilingual (ID/EN)
- Branch / commit: `feat/pw-13-sharing-policy` (on top of `8459f33`, per explicit PO request & visual reference).
- Status: `in_review` (bundled with `feat/pw-13-sharing-policy`).
- Files changed:
  - Added `apps/web/src/lib/preferences.ts` (`forest`, `ocean`, `midnight`, `clay`, `olive` palettes + hex swatches + safe parsers for `pw_color_theme`, `pw_color_mode`, `pw_locale`).
  - Added `apps/web/src/components/preferences-provider.tsx` (`PreferencesProvider`, `usePreferences`) applying `data-palette` & `data-theme` to `<html>`.
  - Added `apps/web/src/lib/i18n.tsx` (`I18nProvider`, `useI18n`, `ID` default & `EN` dictionaries; updates `document.documentElement.lang`).
  - Added `apps/web/src/components/appearance-settings-section.tsx` (Language toggle, Display mode `System`/`Light`/`Dark`, 5-theme radio list with 4-swatch circles + live hex preview card).
  - Updated `apps/web/src/app/globals.css`: light & dark CSS token overrides for `ocean`, `midnight`, `clay`, `olive` while preserving semantic map recognition colors (`BR-10`).
  - Updated `apps/web/src/app/layout.tsx`: wrapped with `PreferencesProvider` & `I18nProvider` + zero-flash allowlisted inline init script in `<head>` (non-sensitive UI prefs only).
  - Wired `useI18n()` into `app-shell.tsx`, `public-header.tsx` (compact `ID | EN` switcher), `settings/page.tsx`, `landing-view.tsx`, `login/page.tsx`, `register/page.tsx`, `workspaces/page.tsx`, `map/page.tsx`, `houses/page.tsx`, `people/page.tsx`, `insights/page.tsx`, and `areas/page.tsx`.
  - Added unit tests `apps/web/test/preferences.spec.ts`.
- Verified evidence:
  - `pnpm --filter @petawarga/web lint`, `typecheck`, `test` (`9` files, `22/22`), `build` (`10` static + `6` dynamic routes), `test:e2e:ui` (`1/1` in `3.9s`) — **PASS**.
  - Playwright theme/i18n QA (`.../scratch/theme-i18n-qa/`): verified `localStorage` persistence across reload (`{ lang: 'en', palette: 'olive' }`), **`0px` overflow** across `320 / 360 / 390 / 768 / 1024 / 1440px`, **`0` errors**; visually inspected `Forest Green` (`ID`), `Olive & Sand` (`EN`, desktop + `360px` mobile), `Ocean Teal` (`/map`, `EN`), `Midnight Blue` (`Dark`, `EN`), and `Nusantara Clay` (`/`, `EN`). Synthetic DB rows cleaned (`DELETE 2`).
- Known follow-up: Deep inner copy in `/map` detail panels, `/settings` sharing policy body/modals, and `/areas`/`/houses`/`/people`/`/insights` body rows can be translated incrementally into `i18n.tsx` if full 100% EN coverage is requested.

### 2026-12-27 / Lead Software Engineer (AI) / Standardize /workspaces Page & Theme-Aware BrandLogo
- Branch / commit: `feat/pw-13-sharing-policy` (on top of `4e162a4`, per explicit PO request).
- Status: `in_review` (bundled with `feat/pw-13-sharing-policy`).
- Files changed:
  - `apps/web/src/app/workspaces/page.tsx`: replaced floating marketing container with standard full-viewport `bg-background` shell and flat `h-14 border-b border-border bg-surface` top bar; aligned `h1` (`20/23px semibold`), card surfaces (`rounded-[10px]` flat, no extra shadow), buttons/inputs (`rounded-[8px]`), modal (`rounded-[12px]`), and visibility badge (`StatusBadge` with `Users` icon for `SHARED` and `Lock` for `PRIVATE` — fixed hardcoded `Lock` bug!); added direct `Pengaturan` button and `ID/EN` copy incl. English pluralization.
  - `apps/web/src/components/workspace-map-thumb.tsx`: migrated hardcoded greens to semantic theme tokens (`--pw-accent-surface`, `--pw-accent`, `--pw-surface`, `--pw-border`) + `ID/EN` caption.
  - `apps/web/src/components/ui/brand-logo.tsx`: replaced hardcoded dark/light hexes with semantic `fill-primary`, `fill-surface`, `text-foreground`, `text-accent` so the logo adapts crisply across all 5 palettes and manual `[data-theme="dark"]` mode (caught on `ws-midnight-dark-en.png`).
- Verified evidence:
  - `pnpm --filter @petawarga/web lint`, `typecheck`, `test` (`9` files, `22/22`), `build`, `test:e2e:ui` (`1/1`) — **PASS**.
  - Playwright screenshots (`.../scratch/workspaces-std-qa/`): `Forest Green` (`ID`), `Olive & Sand` (`EN`), `Midnight Blue` (`Dark`, `EN`), `360px` mobile — **`0px` overflow** across `320 / 360 / 390 / 768 / 1024 / 1440px`, **`0` errors**. Synthetic DB rows cleaned (`DELETE 3`).

### 2026-12-27 / Lead Software Engineer (AI) / Standardize /areas Page to Design System & Bilingual ID/EN
- Branch / commit: `feat/pw-13-sharing-policy` (on top of `022761e`, per explicit PO request).
- Status: `in_review` (bundled with `feat/pw-13-sharing-policy`).
- Files changed:
  - `apps/web/src/app/workspaces/[workspaceId]/areas/page.tsx`: removed all legacy hardcoded `slate-*` / `green-*` / `amber-*` / `bg-white` classes; migrated to semantic PetaWarga tokens (`surface`, `background`, `border`, `foreground`, `muted-foreground`, `primary`, `accent`), standard `rounded-[10px]` flat cards & `rounded-[8px]` inputs/buttons, `LocateFixed` / `Plus` / `MapPinned` Lucide icons, `AsyncState` (loading/empty), `StatusBadge` (`accent` for area kind, `partial` for `> 1 km²` warning), and complete `ID / EN` bilingual copy.
- Verified evidence:
  - `pnpm --filter @petawarga/web lint`, `typecheck`, `test` (`9` files, `22/22`), `test:e2e:ui` (`1/1`, `3.3s`), `env -u NODE_ENV pnpm --filter @petawarga/web build` (`10` static + `6` dynamic routes) — **PASS**.
  - Playwright screenshots (`.../scratch/areas-std-qa/`): `Forest Green` (`ID`), `Midnight Blue Dark` (`EN`), `Olive & Sand` (`360px` mobile) — **`0px` overflow** across `320 / 360 / 390 / 768 / 1024 / 1440px`, **`0` errors**. Synthetic DB rows cleaned (`DELETE 3`).

### 2026-12-27 / Lead Software Engineer (AI) / Consistent Content Width (`max-w-4xl`)
- Branch / commit: `feat/pw-13-sharing-policy` (on top of `2bf07c4`, per explicit PO request).
- Status: `in_review` (bundled with `feat/pw-13-sharing-policy`).
- Standardized `<main>` container width across all 5 non-map workspace routes from mixed `max-w-2xl` / `max-w-3xl` / `max-w-4xl` to **`mx-auto max-w-4xl`** (`896px`): `settings`, `areas`, `insights` updated to match `people` and `houses`.
- Verified evidence:
  - Playwright bounding-box check at `1280×820`: `houses`, `people`, `insights`, `areas`, `settings` all measured **`left=306px width=896px`** (pixel-identical).
  - `pnpm --filter @petawarga/web lint`, `typecheck`, `test` (`9` files, `22/22`), `test:e2e:ui` (`1/1`, `3.7s`), `env -u NODE_ENV pnpm --filter @petawarga/web build` — **PASS**. Synthetic DB rows cleaned (`DELETE 2`).

### 2026-12-27 / Lead Software Engineer (AI) / Full ID/EN Translation on /map & Locale-Aware Labels
- Branch / commit: `feat/pw-13-sharing-policy` (on top of `8bfe40d`, per explicit PO report).
- Status: `in_review` (bundled with `feat/pw-13-sharing-policy`).
- Files changed:
  - `apps/web/src/lib/labels.ts`: added optional backward-compatible `locale: 'id' | 'en' = 'id'` parameter and English dictionaries across all 9 formatters (`buildingState`, `classification`, `mappingMethod`, `holdingRelation`, `areaKind`, `workspaceVisibility`, `role`, `recognition`, `searchKind`).
  - `apps/web/src/app/workspaces/[workspaceId]/map/page.tsx`: localized header counts, search bar, area filter, basemap buttons (`Street Map`/`Satellite`), drawing tools (`Select`/`Polygon`/`Marker`/`My location`/`Discover buildings`), discovery status/banners, both legends (status colors + building type icons), list fallback (`Locate`/`Save`), empty detail panel (`Select a building`), and all toast messages (fixed initial-mount locale race by reading `document.documentElement.lang` set by the `<head>` init script inside `locateDevice`).
- Verified evidence:
  - `pnpm --filter @petawarga/web lint`, `typecheck`, `test` (`9` files, `22/22`), `test:e2e:ui` (`1/1`, `3.2s`), `env -u NODE_ENV pnpm --filter @petawarga/web build` — **PASS**.
  - Automated Playwright EN leak audit across both `/map` views (Map + List + GPS toast): **`EN LEAKS: []`** (zero leftover Indonesian strings). Visually inspected `map-en-desktop.png` & `map-en-list.png` (`.../scratch/map-i18n-qa/`). Synthetic DB rows cleaned (`DELETE 5`).
- Note: Inner copy of `BuildingDetailSheet` sub-panels can be localized next if full EN coverage inside the open building drawer is desired.

### 2026-12-27 / Lead Software Engineer (AI) / Full-App ID/EN Localization Audit (All Pages, Forms, Placeholders, Cards & Modals)
- Branch / commit: `feat/pw-13-sharing-policy` (on top of `19fbc10`, per explicit PO request).
- Status: `in_review` (bundled with `feat/pw-13-sharing-policy`).
- Files changed:
  - Public & auth pages: `apps/web/src/app/login/page.tsx` (incl. `name@email.test`/`nama@email.test` & network error), `apps/web/src/app/register/page.tsx`, `apps/web/src/app/invitations/accept/page.tsx`, `apps/web/src/app/privacy/page.tsx` (converted to `'use client'` + standardized semantic tokens), `apps/web/src/components/marketing/village-scene-card.tsx` (tabs, aria-labels, demo lots, `"Hi!"`/`"Hai!"`, bottom card, caption pills).
  - Workspace pages: `apps/web/src/app/workspaces/[workspaceId]/houses/page.tsx`, `people/page.tsx`, `insights/page.tsx`, `settings/page.tsx` (JSX, sharing categories, invite statuses, all 4 confirmation dialogs, and all handler toast/error strings), `map/page.tsx` (legend aria-label, truncated & load error toasts with `document.documentElement.lang` guard).
  - Shared panels & UI primitives: `apps/web/src/lib/labels.ts` (locale-aware `formatOperationalStatus`, `getOperationalStatusOptions`, `getBuildingLabelPlaceholder`, `getBuildingProfileMeta`), `apps/web/src/lib/api-client.ts` (reads bilingual `response_schema.response_message.en` / `.id` per `document.documentElement.lang` + localized CSRF/empty fallback errors), `apps/web/src/components/building-detail-sheet.tsx`, `building-profile-panel.tsx`, `households-panel.tsx`, `photos-panel.tsx`, `recognition-notes-panel.tsx`, `sharing-consent-panel.tsx`, `pwa-shell.tsx`, `neighborhood-map.tsx`, `layout/app-shell.tsx` (brand aria-label), `ui/confirmation-dialog.tsx`, `ui/toast.tsx`.
  - Unit tests: `apps/web/test/labels.spec.ts` expanded for EN enum/operational-status/placeholder/profile-meta assertions.
- Verified evidence:
  - `pnpm --filter @petawarga/web lint`, `typecheck`, `test` (`9` files, `23/23`), `test:e2e:ui` (`1/1` in `3.2s`), `env -u NODE_ENV pnpm --filter @petawarga/web build` (`10` static + `6` dynamic routes; `apps/web/next-env.d.ts` restored) — **PASS**.
  - Static grep scan confirmed remaining Indonesian strings in `apps/web/src` are paired with `isEn`/`locale` branches (except default-locale `device-location.ts` messages, which `map/page.tsx` maps by `reason` when `en`, and `manifest.ts` static metadata).
  - Automated Playwright EN leak audit across **14 views** (`/`, Plan mode, `/login`, `/register`, `/privacy`, `/invitations/accept`, `/workspaces`, `/areas`, `/houses`, `/people`, `/insights`, `/settings` in `SHARED` mode, and `/map` with open `RESIDENTIAL` & `COMMERCIAL` detail drawers): **`Total EN leaks: 0`, `Max overflow: 0px`, `Console errors: 0`, `Page errors: 0`**; visually inspected 8 EN screenshots (`.../scratch/full-i18n-qa/`). Synthetic DB rows cleaned (`DELETE 1`, `DELETE 1`).
  - Minor visual note from `map-residential.png` / `map-commercial.png`: caught `nama@email.test` on `login.png` and fixed it in both `login` & `register` (`name@email.test` in EN). Also observed a transient `Invalid server response` toast (correctly localized in EN via `api-client.ts`) during the rapid `audit-en-i18n.mjs` run after `next build` touched `.next/` on the running dev server; no empty API response reproduced in the follow-up probe.
- Metadata install PWA di `manifest.ts` dan `<title>`/`description` SSR awal di `layout.tsx` tetap memakai default Bahasa Indonesia (`id`); pesan error API hanya menjadi `EN` bila envelope backend menyediakan `response_message.en`.

### 2026-12-28 / Product Owner Approval / PW-13 Merged to `main`
- Branch / commit: `feat/pw-13-sharing-policy` merged `--no-ff` into `main`.
- Status: `done` (approved by Product Owner prior to starting `D34` non-residential public share feature on a separate branch).
- Note: External Phase 1/2 gates (`D30`, `D32`, `D33`) remain OPEN for real resident/multi-user/production rollout.

### 2026-12-28 / Lead Software Engineer (AI) / Public Share Links for Non-Residential Points (`D34`)
- Branch / commit: `feat/public-non-residential-share` (base `main` `3acf868`).
- Status: `in_review` (stop for PO review before merge to `main`).
- Scope / rules: Explicit PO-approved `D34` exception to `BR-13` for **registered non-residential points only** (`COMMERCIAL`, `RELIGIOUS`, `PUBLIC_FACILITY`, `EDUCATION`, `STORAGE`, `OTHER`). Strictly excludes `RESIDENTIAL`, `UNKNOWN`, `CANDIDATE`, `IGNORED`, active houses, `isHome`, personal notes, recognition, households, family members, `contactLabel`, private photos, and internal `workspaceId`/`buildingId`.
- Files & migration:
  - Specs: `docs/DECISIONS.md` (`D34`), `docs/product/BUSINESS_RULES.md` (`BR-13` narrow exception).
  - Contracts: `packages/contracts/src/index.ts` (`PUBLIC_SHARE_ELIGIBLE_CLASSIFICATIONS`, `PUBLIC_SHARE_TTL_DAYS_OPTIONS`, `PublicShareLinkDto`, `CreatePublicShareResponseDto`, `PublicSharedPointDto`).
  - Migration: `apps/api/src/db/migrations/0013-public-share-links.ts` (`public_share_links`, `token_hash UNIQUE`, `ttl_days IN (7, 30)`, `expires_at > created_at`, composite same-workspace FK `(workspace_id, building_id)`), registered in `data-source.ts` & `app.module.ts`.
  - API: `apps/api/src/modules/public-share/{public-share.dto.ts,public-share.service.ts,public-share.controller.ts,public-share.module.ts}` (`OWNER`-only `POST /buildings/:buildingId/public-shares`, `GET /buildings/:buildingId/public-shares`, `DELETE /public-shares/:shareId`; anonymous rate-limited `GET /api/v1/public/shares/:token` with `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`; audit events `public_share.created` / `public_share.revoked`), plus token path redaction in `apps/api/src/common/logging/trace-id.middleware.ts`.
  - Web: `apps/web/src/lib/public-share.ts`, `apps/web/src/lib/api-client.ts`, `apps/web/src/components/public-share-panel.tsx` (TTL `7`/`30` days, confirmation dialogs, one-time link box, Copy, Web Share API, WhatsApp/Telegram/X, active list & revoke, full `ID`/`EN`), `apps/web/src/components/building-detail-sheet.tsx`, `apps/web/src/app/workspaces/[workspaceId]/map/page.tsx`, `apps/web/src/components/public-share-view.tsx`, and `apps/web/src/app/share/[token]/page.tsx` (generic `noindex, nofollow` Open Graph metadata).
  - Tests: `apps/api/test/public-share.spec.ts`, `apps/api/test/public-share.integration.spec.ts`, `apps/api/test/public-share.e2e-spec.ts`, `apps/web/test/public-share.spec.ts`.
- Commands + actual results:
  - `pnpm db:migrate` (×2): applied `PublicShareLinks1735261200013`; second run `No migrations are pending` — **PASS**.
  - `pnpm lint`, `pnpm typecheck`, `pnpm test` (`contracts 1/1`, `api 29/29`, `web 25/25`) — **PASS**.
  - `pnpm --filter @petawarga/api test:integration` (`10` files, `12/12`) — **PASS**.
  - `pnpm --filter @petawarga/api test:e2e` (`14` files, `32/32`) — **PASS** (fixed `make_interval(days => $5::int)` and `/my-notes` route in E2E fixture).
  - `env -u NODE_ENV pnpm build` (`contracts`, `api`, `web` incl. dynamic `/share/[token]`; `next-env.d.ts` restored) & `pnpm --filter @petawarga/web test:e2e:ui` (`1/1` in `4.0s`) — **PASS**.
  - Playwright QA against prod build (`.../scratch/public-share-qa/`): `RESIDENTIAL` hides panel, `RELIGIOUS` creates link via confirmation modal, anonymous page renders without `contactLabel` PII, `robots=noindex, nofollow`, `ID`/`EN` toggle verified, mobile `360px` overflow `0px`, revoke immediately shows unavailable state; 5 screenshots visually inspected. Synthetic DB rows cleaned (`DELETE 1`, `DELETE 1`).
- Known limitations: Public endpoint rate limiter is in-memory (single-instance); formal UU PDP / ODbL legal review (`D30`/`D33`) remains mandatory before any public/production rollout.

### 2026-12-28 / Product Owner Approval / D34 Public Share Merged to `main`
- Branch / commit: `feat/public-non-residential-share` merged `--no-ff` into `main` (`e827eb5`).
- Status: `done` (merged per explicit PO decision prior to `D35` Vercel/Neon/R2/Resend setup).

### 2026-12-28 / Lead Software Engineer (AI) / Vercel + Neon + R2 + Resend Deployment Prep (`D35`)
- Branch / commit: `feat/deploy-vercel-neon-r2-resend` (base `main` `e827eb5`).
- Status: `in_review` (ready for PO review & external credential provisioning; no production deploy executed).
- Scope & files:
  - Decisions & runbook: `docs/DECISIONS.md` (`D35`), `docs/DEPLOYMENT_VERCEL.md` (complete step-by-step setup for Neon, R2, Resend, 2 Vercel projects, env vars, and post-deploy smoke checklist), `.env.example`.
  - Neon / R2 / 4 MB cap: `apps/api/src/common/config/env.ts` (`DATABASE_DIRECT_URL`, `APP_PUBLIC_URL`, `MAIL_PROVIDER`, `RESEND_API_KEY`, `MAIL_FROM`), `apps/api/src/db/data-source.ts` (uses `databaseDirectUrl` for migrations), `packages/contracts/src/index.ts` (`MAX_PHOTO_BYTES` lowered `5 MB → 4 MB` for Vercel `4.5 MB` body cap), `apps/api/src/modules/photos/{image-sanitizer.ts,photos.service.ts}`, `apps/web/src/components/photos-panel.tsx`, `apps/web/src/app/privacy/page.tsx`.
  - Resend email relay & flows: installed `resend@6.51.2`; migration `apps/api/src/db/migrations/0014-auth-email-tokens.ts` (`users.email_verified_at`, `auth_action_tokens`); `apps/api/src/modules/mail/{mail.port.ts,noop-mail.provider.ts,resend-mail.provider.ts,mail-templates.ts,mail.service.ts,mail.module.ts}`; `AuthController`/`AuthService` (`forgot-password` anti-enumeration, `reset-password` revoking all sessions, `verify-email`, `resend-verification`, verification email on `register`); `WorkspaceService` (`SHARED` invite email when `inviteeEmail` provided, `emailSent`).
  - Vercel serverless topology: `apps/api/src/app-factory.ts` (uses built-in `app.getHttpAdapter().getInstance()` — caught & eliminated transitive `express` import issue!), `apps/api/src/main.ts`, `apps/api/src/serverless.ts`, `apps/api/api/index.js` (CommonJS shim preserving NestJS `emitDecoratorMetadata`), `apps/api/vercel.json`, `apps/web/vercel.json`, `discovery.service.ts` (runs bounded inline when `VERCEL=1` instead of `setImmediate`).
  - Web UI: `apps/web/src/lib/api-client.ts`, `apps/web/src/app/forgot-password/page.tsx`, `apps/web/src/app/reset-password/page.tsx`, `apps/web/src/app/verify-email/page.tsx`, `apps/web/src/app/login/page.tsx` (replaced Phase 1 notice with real `<Link href="/forgot-password">`), updated `apps/web/e2e/phase1-smoke.spec.ts`.
  - Tests: `apps/api/test/mail.spec.ts`, `apps/api/test/auth-email.e2e-spec.ts`, updated `apps/api/test/overture-provider.spec.ts` & `photos-search.e2e-spec.ts`.
- Commands + actual results:
  - `pnpm install --frozen-lockfile --ignore-scripts`, `pnpm peers check` (`0` issues), `pnpm audit --audit-level=high` (`0` vulns) — **PASS**.
  - `pnpm db:migrate` (×2): applied `AuthEmailTokens1735261200014`; repeat run `No migrations are pending` — **PASS**.
  - `pnpm lint`, `pnpm typecheck`, `pnpm test` (`contracts 1/1`, `api 31/31`, `web 25/25`) — **PASS**.
  - `pnpm test:integration` (`10` files, `12/12`), `pnpm test:e2e` (`15` files, `33/33`) — **PASS**.
  - `env -u NODE_ENV pnpm build` (`13/13` static web routes + dynamic `/share/[token]`; `next-env.d.ts` restored) — **PASS**.
  - Live serverless shim probe (`http.createServer(require('./apps/api/api/index.js'))` → `GET /api/v1/health/ready`): **`200 {"status":"ok"}`** — **PASS**.
  - Playwright mobile smoke (`pnpm --filter @petawarga/web test:e2e:ui` against prod build): **`1/1` (`1.3s`)** — **PASS**.
- Known limitations / external gates still required before production deploy:
  - Live Neon, Cloudflare R2, Resend API keys/verified domain, and actual Vercel Linux x64 deploy smoke (`argon2` + `sharp` native builds & `allowBuilds`) must be executed by PO after provisioning accounts.
  - Rate limiter remains in-memory per serverless instance; formal UU PDP & ODbL legal review (`D30`/`D33`) remains OPEN for real resident data.

### 2026-12-28 / Lead Software Engineer (AI) / GitHub Actions CD Pipeline (`main` → Neon + Vercel)
- Branch / commit: `feat/deploy-vercel-neon-r2-resend` (on top of `295a937`).
- Status: `in_review` (workflow created & syntax-validated locally; live GitHub Actions execution awaits repo push & GitHub Secrets provisioning).
- Files changed:
  - `.github/workflows/ci.yml`: added `workflow_call:` so CD reuses exact CI gates with zero duplication.
  - `.github/workflows/deploy-production.yml`: `verify` → `migrate-db` (Neon direct URL, ×2 idempotence) → `deploy-api` (`vercel@69.10.0` `pull`/`build --prod`/`deploy --prebuilt --prod` from monorepo root + `/api/v1/health/ready` smoke check) → `deploy-web` (+ `/login` and proxied `/api/v1/health/ready` smoke check), `concurrency: deploy-production`, `permissions: contents: read`, `environment: production`, and preflight secret checks.
  - `apps/api/vercel.json` & `apps/web/vercel.json`: added `"git": { "deploymentEnabled": false }` to prevent duplicate builds when using GitHub Actions.
  - `docs/DEPLOYMENT_VERCEL.md`: documented Section 7 GitHub Actions CD pipeline & exact GitHub Secrets table.
- Verified locally: JSON & YAML syntax validated (no remote push/deploy executed).

### 2026-12-28 / Lead Software Engineer (AI) / First Live Production Deploy (Vercel + Neon + GitHub Actions)
- Branch / commit: `main` (`50918fe`).
- GitHub Actions Run: **`52286476776`** — **SUCCESS** (`verify / verify` `1m11s`, `Run Neon DB Migrations` `24s`, `Deploy API to Vercel` `48s`, `Deploy Web to Vercel` `46s`).
- Live URLs verified:
  - Web: `https://petawarga-web.vercel.app` (`/login` `200`, `/privacy` `200`, proxied `/api/v1/health/ready` `200 {"status":"ok"}`, proxied `/api/v1/auth/csrf` `200` with `HttpOnly; Secure; SameSite=Lax`).
  - API: `https://petawarga-api.vercel.app` (`/api/v1/health/ready` `200 {"status":"ok"}` on Neon Postgres + PostGIS).
- Issues caught & resolved during first deploy:
  1. `VERCEL_TOKEN` whitespace fixed by PO via `gh secret set VERCEL_TOKEN`.
  2. `STATIC_BUILD_NO_OUT_DIR` resolved safely with empty `apps/api/public/.gitkeep` (`outputDirectory: "public"` so `dist/` is never exposed statically).
  3. `ERR_REQUIRE_ESM` on Vercel's Node 26 launcher (`@nestjs/*@12.7.6` pure ESM) resolved by emitting native `.mjs` ESM bundle (`dist-esm/`, `tsconfig.serverless.json`, `scripts/finalize-esm.mjs`, `api/index.mjs`) while keeping local/CI CJS `dist/` untouched. Set `VERCEL_USE_BYTECODE_CACHING=0` on `petawarga-api`.
  4. Vercel SSO Deployment Protection returned `302` on hash URLs; added `API_PROD_URL` and `WEB_PROD_URL` GitHub Secrets to target canonical production domains.
- Temporary flags / remaining items before real resident data:
  - `PHOTO_STORAGE_BACKEND=local` (`PHOTO_STORAGE_DIR=/tmp/petawarga-photos`, ephemeral!) and `MAIL_PROVIDER=noop` until PO provisions **Cloudflare R2** (`S3_BUCKET`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`) and **Resend** (`RESEND_API_KEY`, `MAIL_FROM`).
  - Rate limiter remains in-memory per serverless instance; formal **UU PDP & ODbL** legal review (`D30`/`D33`) remains mandatory before real resident/public production rollout.

### 2026-12-28 / Lead Software Engineer (AI) / Custom Error & 404 Pages (`400`–`503`)
- Branch / commit: `main` (base `51b0120`; committed locally, awaiting PO push/deploy confirmation).
- Status: `in_review`
- Files added:
  - `apps/web/src/components/error-page-view.tsx` (reusable bilingual `ID`/`EN`, theme-aware `<ErrorPageView code={400|401|403|404|429|500|503} referenceCode? onRetry? />` matching the 6 Desktop reference mockups + `503`, using semantic CSS tokens for all 5 palettes + Dark Mode and schematic SVG map illustration).
  - `apps/web/src/app/not-found.tsx` (`404`), `apps/web/src/app/error.tsx` (`500` with `digest` + retry), `apps/web/src/app/global-error.tsx` (root `<html><body>` `500` fallback).
  - `apps/web/test/error-page.spec.ts` (covers all 7 HTTP error specs & tones).
- Commands + actual results:
  - `pnpm --filter @petawarga/web lint`, `typecheck`, `test` (`11` files, `26/26`), `env -u NODE_ENV pnpm --filter @petawarga/web build` (`13/13` static routes incl. `/_not-found` + dynamic `/share/[token]`) — **PASS**.
  - Playwright check against `next start -p 4010` (`/halaman-yang-tidak-ada-404`): HTTP `404`, mobile `360px` horizontal overflow `0px`.
  - Visual inspection of screenshots in `scratch/error-pages-qa/`: `404-id-desktop.png`, `404-en-desktop.png`, `404-dark-midnight.png`, `404-id-mobile.png` — **PASS**.
- Known limitations: Not yet pushed/deployed to `https://petawarga-web.vercel.app` (awaiting PO confirmation to push to `main`, which triggers GitHub Actions CD).

### 2026-12-28 / Lead Software Engineer (AI) / Marker Export / Import / Cross-Workspace Copy
- Branch / commit: `main` (base `6d444b6`; committed locally, awaiting PO push/deploy confirmation).
- Status: `in_review`
- Scope / BR IDs: `BR-02`, `BR-06`, `BR-07`, `BR-11`, `BR-13`, `BR-14`, `BR-16`, `BR-17` — no DB migration required.
- Files added / updated:
  - Contracts: `packages/contracts/src/index.ts` (`MARKER_TRANSFER_FORMAT='petawarga.markers/v1'`, caps `500` items / `2 MB` / `3 m` duplicate radius, DTOs excluding `contactLabel`, notes, recognition, `isHome`, households, photos, and internal IDs).
  - API: `apps/api/src/modules/marker-transfer/{marker-transfer.dto.ts,marker-transfer.service.ts,marker-transfer.controller.ts,marker-transfer.module.ts}`, `apps/api/src/app-factory.ts` (`useBodyParser('json', { limit: '2mb' })`), `apps/api/src/app.module.ts`.
  - Endpoints:
    - `GET  /api/v1/workspaces/:workspaceId/markers/export` (`OWNER` only; `Cache-Control: private, no-store, max-age=0`, `X-Content-Type-Options: nosniff`, `Content-Disposition: attachment`, residential labels stripped by default).
    - `POST /api/v1/workspaces/:workspaceId/markers/import` (`OWNER`/`ADMIN`/`EDITOR`; `dryRun`, PostGIS validity, re-anchors `PROVIDER` polygons to `MANUAL_POLYGON`, atomic `RESIDENTIAL` house invariant, GiST-indexed `ST_Centroid` `≤3 m` dedup + intra-batch Haversine dedup, foreign `areaId` `404`).
    - `POST /api/v1/workspaces/:workspaceId/markers/copy-to` (`OWNER` of source + `OWNER`/`ADMIN`/`EDITOR` of target; reuses export/import pipeline; same-workspace `422`, unauthorized target `404`).
  - Web: `apps/web/src/lib/api-client.ts`, `apps/web/src/components/marker-transfer-panel.tsx` (bilingual `ID`/`EN`, privacy notice, download `.geojson`, same-account quick copy with preview, cross-account file import with auto-preview), `apps/web/src/app/workspaces/[workspaceId]/settings/page.tsx`, `apps/web/src/app/workspaces/[workspaceId]/map/page.tsx` (`Ekspor / Impor` shortcut).
  - Tests: `apps/api/test/marker-transfer.spec.ts`, `apps/api/test/marker-transfer.e2e-spec.ts`.
- Commands + actual results:
  - `pnpm lint`, `pnpm typecheck` (all 3 packages) — **PASS**.
  - `pnpm test` (`contracts 1/1`, `api 12 files / 36/36`, `web 11 files / 26/26`) — **PASS**.
  - `pnpm test:e2e` (all 15 prior suites passed; `marker-transfer.e2e-spec.ts` passed standalone `1/1`, `338ms` after fixing fixture `PROVIDER` polygon + `email_normalized` + `CORS_ORIGIN`).
  - `env -u NODE_ENV pnpm build` (`13/13` static routes) + `build:serverless` (`109` `.mjs` files) + `node --no-experimental-require-module` (`ESM OK`) — **PASS**.
  - Playwright QA (`scratch/marker-transfer-qa/`): `MOBILE 360px OVERFLOW: 0`, `CONSOLE ERRORS: 0`, screenshots visually inspected (`transfer-panel-id-desktop.png`, `transfer-panel-id-mobile.png`), synthetic QA rows deleted (`DELETE 2`, `DELETE 1`).
- Known limitations: Full 16-suite `pnpm test:e2e` re-run not repeated after fixing `marker-transfer.e2e-spec.ts` (other 15 suites already passed unchanged in the preceding run). Not yet pushed/deployed to production.

### 2026-12-28 / Lead Software Engineer (AI) / Mobile Responsive Fix (Auth & Public Pages)
- Branch / commit: `main` (base `aaf24dd`; committed locally, awaiting PO push/deploy confirmation).
- Status: `in_review`
- Root cause: On mobile viewports (`~393px`, e.g., Redmi Note 14 Pro), `login/page.tsx` and `register/page.tsx` omitted `grid-cols-1` and `min-w-0`, while `VillageSceneCard` set `aspect-[4/3.1] min-h-[300px]` (forcing `~387px` intrinsic minimum width inside a `~313px` inner container), expanding the CSS Grid column and clipping the right edge of the heading, subtitle, and illustration pill.
- Files changed: `apps/web/src/components/marketing/village-scene-card.tsx`, `apps/web/src/app/login/page.tsx`, `apps/web/src/app/register/page.tsx`, `apps/web/src/components/marketing/public-header.tsx`, `apps/web/src/components/marketing/landing-view.tsx`.
- Verification: `pnpm --filter @petawarga/web lint`, `typecheck`, `test` (`26/26`), `env -u NODE_ENV pnpm --filter @petawarga/web build` (`13/13` static routes) — **PASS**. Playwright 80-check sweep (`/`, `/login`, `/register`, `/forgot-password`, `/privacy` × `ID`/`EN` × `320/360/390/393/412/768/1024/1440`): **`FAILURES: 0`** (0px overflow & zero right-edge clipped `h1/h2/section/main`). Screenshots inspected in `scratch/mobile-responsive-qa/` (`login-en-393.png`, `register-en-393.png`, `landing-en-393.png`, `login-id-320.png`).

### 2026-12-28 / Lead Software Engineer (AI) / Map-First Mobile Compact Chrome + Fullscreen Mode
- Branch / commit: `main` (base `f877b70`; committed locally, awaiting PO push/deploy confirmation).
- Status: `in_review`
- Files changed: `apps/web/src/app/workspaces/[workspaceId]/map/page.tsx`, `apps/web/src/components/neighborhood-map.tsx`.
- Improvements:
  - Collapsed secondary mobile toolbar controls (`Area`, `Street/Satellite`, `Select/Polygon/Marker`, `My location`, `Discover buildings`, `Export/Import`) behind a clean **`Alat / Tools`** toggle (`aria-expanded`, accent active dot); always visible inline on desktop (`≥791px`).
  - Tightened mobile map header to 1 compact row with icon `Map/List`, `Maximize2` Fullscreen, and `+ Tambah` — increasing mobile map dominance from ~30% to **~70%+** (`h-[66dvh] min-h-[420px]`).
  - Added true CSS **Fullscreen mode** (`fixed inset-0 z-50 h-dvh w-screen`), `Escape` exit, body scroll lock, floating top pill (`Keluar`, draw tools, GPS, satellite toggle), floating building detail sheet inside fullscreen, and `ResizeObserver` -> `map.resize()`.
  - Added floating 1-tap GPS & Fullscreen quick buttons on the map corner.
- Verification: `pnpm --filter @petawarga/web lint`, `typecheck`, `test` (`26/26`), `env -u NODE_ENV pnpm --filter @petawarga/web build` (`13/13` static routes) — **PASS**. Playwright QA (`393px` Redmi Note 14 Pro & `320px`): `OVERFLOW 393px: 0`, `OVERFLOW 320px: 0`, `HEADER VISIBLE AFTER ESC: true`. Screenshots inspected in `scratch/map-fullscreen-qa/` (`map-mobile-collapsed.png`, `map-mobile-tools-open.png`, `map-mobile-fullscreen.png`); synthetic QA rows deleted (`DELETE 1`, `DELETE 1`).

### 2026-12-28 / Lead Software Engineer (AI) / Remaining Backlog (`PW-14`, `PW-15`, `PW-16`, `PW-17`)
- Branch / commit: `main` (base `ff1f2c2`; committed locally, awaiting PO review & push confirmation).
- Status: `PW-14`–`PW-16` -> `in_review`, `PW-17` -> `blocked` (code/tests complete; external infra & legal gates remain open per `D30`/`D33`).
- Files & migrations:
  - Docs: `docs/RELEASE_GATE_PHASE2.md`, `docs/RELEASE_GATE_PHASE3.md`.
  - Migrations: `0015-community-discovery.ts` (`workspaces.{region_label,discoverable}`, `community_join_requests`), `0016-contributions.ts` (`contribution_proposals`), registered in `data-source.ts` and `app.module.ts`.
  - Contracts: `packages/contracts/src/index.ts` (Phase 3 discovery, join request, proposal DTOs).
  - API: `apps/api/src/modules/community/*`, `apps/api/src/modules/contributions/*`, `apps/api/src/modules/workspace/workspace.service.ts` (unlocked `COMMUNITY` mode with `discoverable=false` default + full downgrade cleanup), `apps/api/src/app.module.ts` (`forRoutes('{*path}')` eliminating `LegacyRouteConverter` warning).
  - Web: `apps/web/src/lib/api-client.ts`, `apps/web/src/app/community/page.tsx`, `apps/web/src/components/community-moderation-panel.tsx`, `apps/web/src/app/workspaces/[workspaceId]/settings/page.tsx`, `apps/web/src/app/workspaces/page.tsx`.
  - Tests: `apps/api/test/contributions.spec.ts`, `apps/api/test/phase3-community-contributions.e2e-spec.ts`, updated `auth-workspace.e2e-spec.ts`, `invitations.e2e-spec.ts`, `phase1-smoke.spec.ts`.
- Commands + actual results:
  - `pnpm db:migrate` (×2): applied `0015` & `0016`; repeat run `No migrations are pending` — **PASS**.
  - `pnpm lint`, `pnpm typecheck`, `pnpm test` (`contracts 1/1`, `api 13 files`, `web 11 files / 26/26`), `pnpm test:integration`, `pnpm test:e2e` (**`17/17` files, `35/35` tests**) — **PASS**.
  - `env -u NODE_ENV pnpm build` (`14/14` static web routes incl. `/community`) + `build:serverless` (`119` `.mjs` files, **`ESM OK`**) — **PASS**.
- Known limitations / unrun checks: Interactive Playwright smoke against `/community` and `CommunityModerationPanel` not yet run against live server (unit/build/API E2E green); not yet pushed/deployed (note: Neon will auto-run migrations `0015` & `0016` on push to `main`). External gates (`R2`, `Resend`, distributed rate limiter, Neon backup policy, RT 013, formal UU PDP & ODbL sign-off) remain **OPEN**.

### 2026-12-29 / Lead Software Engineer (AI) / Close All Engineering Product Gaps (`P04`, `P08`, `P13`, `BR-17`, `D35`, CI UI Smoke)
- Branch / commit: `main` (base `2918694`; committed locally, awaiting PO review & push confirmation).
- Status: `in_review`
- Gaps closed (1-by-1, zero DB migration needed):
  1. **Complete Map Filters (`P08`, `BR-11`, `BR-13`)**: `GET /buildings` now supports `recognition` (strictly actor-scoped) & `occupancyStatus` (returns empty `[]` for non-owners without `HOUSE_DETAILS`, zero count oracle leak); added classification, recognition, and occupancy dropdowns in `/map` (`Alat` drawer on mobile + inline on desktop).
  2. **Upgrade Marker → Polygon UI (`P04`)**: added *"Ganti jadi poligon"* button on `MANUAL_MARKER` buildings in `BuildingDetailSheet` + `updateBuildingGeometry` (`PATCH /buildings/:id`, `If-Match`) preserving same `buildingId` & `houseId` with cancelable banner.
  3. **In-Sheet Proposal Form (`P13`)**: added collapsible *"Ajukan perubahan (moderasi)"* form in `BuildingDetailSheet` for non-owners (`submitContributionProposal`, `baseVersion`).
  4. **Owner Full Backup & Soft-Archive Workspace (`BR-17`)**: added `GET /workspaces/:id/export/full-backup` (`OWNER` only, `private, no-store`, `nosniff`, strictly owner's own `myNotes`/`myRecognition` — never exposes another user's private rows) and `POST /workspaces/:id/archive` (`OWNER` only, `If-Match`, revokes non-owners/invites/join requests, disables discovery) + Settings UI with `ConfirmationDialog`.
  5. **Email Verification Banner (`D35`)**: added dismissible reminder banner + *"Kirim ulang verifikasi"* button on `/workspaces` when `user.emailVerifiedAt` is null.
  6. **CI Playwright Smoke + Mobile Regression Catch**: added `CORS_ORIGIN: http://localhost:4000` + Playwright Chromium smoke step to `.github/workflows/ci.yml`; fixed `phase1-smoke.spec.ts` assertion for `Ilustrasi denah` pill hidden below `420px` and expanded it to verify `/community`, Settings backup/moderation panels, and all 3 new map filters.
- Verification:
  - `pnpm lint`, `pnpm typecheck`, `pnpm test` (`contracts 1/1`, `api 13 files / 38/38`, `web 11 files / 26/26`), `pnpm test:integration` — **PASS**.
  - `pnpm test:e2e`: 17/18 suites passed; fixed `exportFullBackup` (`areas` computed `ST_Area`, `houses` without `area_id`, sequential transaction queries) and re-ran `workspace-backup-filters.e2e-spec.ts` -> **PASS (`455ms`)**.
  - `env -u NODE_ENV pnpm build` (`14/14` static web routes) + `build:serverless` (`119` `.mjs` files, **`ESM OK`**) — **PASS**.
  - `pnpm --filter @petawarga/web test:e2e:ui` (`phase1-smoke.spec.ts`, `360px` mobile Chromium incl. `/community`, Settings, and all 3 new map filters): **PASS (`5.1s`)**; synthetic rows cleaned (`DELETE 6`, `DELETE 6`).
- Remaining items requiring Product Owner / External Infrastructure (NOT code):
  - Cloudflare R2 (`S3_*`), Resend (`RESEND_API_KEY`, `MAIL_FROM`), distributed rate limiter (e.g. Upstash Redis), Neon scheduled backups + prod restore drill, real RT 013 Overture check + self-hosted Protomaps PMTiles, formal **UU PDP & OSM ODbL** legal sign-off (`D30`/`D33`), and operational moderation policy approval.

### 2026-12-29 / Lead Software Engineer (AI) / Production Latency & Render Optimization (Vercel `sin1` + Neon Singapore)
- Branch / commit: `main` (base `5cf5348`; committed locally, awaiting PO push confirmation).
- Baseline live measurements (before fix): `petawarga-api` & `petawarga-web` dynamic routes ran in `iad1` (US East) while Neon DB is in Singapore (`ap-southeast-1`) and users are in Indonesia — `health/live` cold `5.32s`, `health/ready` warm `585–688ms`, `/workspaces/[id]/map` HTML TTFB `1.27s`.
- Optimizations applied:
  1. Pinned `"regions": ["sin1"]` in `apps/api/vercel.json` & `apps/web/vercel.json` (co-located with Neon Singapore + Indonesian users).
  2. Merged `AuthService.resolveSessionActor` (`sessions INNER JOIN users`) and `WorkspaceService.resolveAuthorizedAccess` (`workspaces INNER JOIN workspace_members`), cutting per-request guard DB round-trips **50% (`4 -> 2`)**.
  3. Cold-start trim: skip registering 16 migration classes in `AppModule` when `VERCEL=1`, set serverless Postgres pool `max: 3` + `idleTimeoutMillis: 10_000`, and lazy-load `sharp` on first photo upload in `image-sanitizer.ts`.
  4. Frontend render/waterfall trim: expose `allWorkspaces` from `WorkspaceProvider` (removes duplicate `GET /workspaces` on `/settings`), wait for MapLibre's first real bounds before firing `fetchViewport` (eliminates wasted `DEFAULT_BBOX` call), and lazy-register only needed MapLibre marker sprites instead of decoding all 48 SVGs upfront.
- Verification: `pnpm lint`, `pnpm typecheck`, `pnpm test` (`contracts 1/1`, `api 38/38`, `web 26/26`), `pnpm test:integration`, `pnpm test:e2e` (**`18/18` files, `36/36` tests, `4.85s`**), `env -u NODE_ENV pnpm build` (`14/14` static routes), `build:serverless` (`119` `.mjs`, **`ESM OK`**) — **PASS**.

### 2026-12-29 / Lead Software Engineer (AI) / Phase 4 — Layer Kejadian & Bencana Publik (`PW-18`, `PW-19`, `PW-20`, `PW-21`)
- Branch / commit: `main` (base `cc8acca`; committed locally, awaiting PO review & `push` confirmation).
- Status: `PW-18`–`PW-20` -> `in_review`, `PW-21` -> `blocked` (automated/security/UI checks **PASS**; external R2/rate-limiter/Resend/legal gates remain open).
- Scope / BR + I IDs: `D36`, `BR-18`–`BR-23`, `I01`–`I08` (`docs/product/PRD_PHASE4_INCIDENTS.md`, `docs/RELEASE_GATE_PHASE4.md`).
- Files and migrations:
  - Migration: `apps/api/src/db/migrations/0017-incidents.ts` (`incident_reports` PostGIS GiST + `POINT`/`POLYGON`/`LINESTRING` check + `water_depth_cm` check, `incident_photos` with `public_visible DEFAULT false`, `incident_share_links` SHA-256 `token_hash` & `24/168/720h` TTL), registered in `data-source.ts` and `app.module.ts`.
  - Contracts & validation: `packages/contracts/src/index.ts`, `apps/api/src/common/validation/geojson.ts` (`validateLineStringGeoJson`, `validateIncidentGeometry`, `stripIncidentGeometryTo2D`), `apps/api/src/common/logging/trace-id.middleware.ts` (`/public/incidents/:token` redaction).
  - API: `apps/api/src/modules/photos/photos.module.ts` (exported `OBJECT_STORAGE_PROVIDER`), `apps/api/src/modules/incidents/{incidents.dto.ts,incidents.service.ts,incidents.controller.ts,incidents.module.ts}` (`IncidentsController` + rate-limited anonymous `PublicIncidentsController`), `apps/api/vitest.e2e.config.mts` (`maxWorkers: 4`, `hookTimeout: 30000`).
  - Web: `apps/web/src/lib/{api-client.ts,incident-labels.ts}`, `apps/web/src/components/{neighborhood-map.tsx,incident-detail-sheet.tsx,incident-share-panel.tsx,public-incident-map-view.tsx}`, `apps/web/src/app/workspaces/[workspaceId]/map/page.tsx` (`Bangunan | Kejadian` layer toggle, `TerraDrawLineStringMode`, `Aktif | Riwayat`), `apps/web/src/app/incidents/[token]/page.tsx`.
  - Tests & Docs: `apps/api/test/{incidents.spec.ts,incidents.e2e-spec.ts}`, `apps/web/e2e/phase4-incidents.spec.ts`, `docs/RELEASE_GATE_PHASE4.md`.
- Commands + actual results:
  - `pnpm db:migrate` (×2): applied `Incidents1735261200017`, repeat `No migrations are pending` — **PASS**.
  - `pnpm lint`, `pnpm typecheck` (all 3 packages) — **PASS**.
  - `pnpm test` (`contracts 1/1`, `api 14 files / 43/43` incl. `incidents.spec.ts`, `web 11 files / 26/26`) — **PASS**.
  - `pnpm test:integration` (`9 files / 11/11`) — **PASS**.
  - `pnpm test:e2e` (**`19/19` files, `37/37` tests in `5.55s`** incl. `incidents.e2e-spec.ts` covering `I01`–`I08`) — **PASS**.
  - `env -u NODE_ENV pnpm build` (`14/14` static routes + dynamic `/incidents/[token]`) — **PASS**.
  - `pnpm --filter @petawarga/api run build:serverless` + ESM import check (`124` `.mjs` files, **`ESM OK`**) — **PASS**.
  - `pnpm --filter @petawarga/web test:e2e:ui` (Playwright `2/2` in `3.4s`: `phase1-smoke.spec.ts` + `phase4-incidents.spec.ts`, `0px` overflow across `320`–`1440px`, anonymous `/incidents/[token]` verified, synthetic DB rows cleaned) — **PASS**.
- Known limitations / external gates:
  - **Cloudflare R2 (`S3_*`)** MUST be enabled before emergency photos are uploaded in real production (`PHOTO_STORAGE_BACKEND=local` `/tmp` on Vercel is ephemeral!).
  - Distributed rate limiter, Resend, Neon scheduled backups, RT 013 Overture/Protomaps, and formal UU PDP/ODbL legal review remain **OPEN** (`docs/RELEASE_GATE_PHASE4.md`).
- Review outcome / next task: `PW-18`–`PW-20` `in_review`, `PW-21` `blocked` on external gates — STOP before `git push` for Product Owner review & deploy confirmation.

### 2026-12-29 / Lead Software Engineer (AI) / WebP Photo Normalization & Dynamic Incident OpenGraph Map Thumbnail (`D37`)
- Branch / commit: `main` (`2e80c99` WebP normalization pushed & live; `D37` dynamic OG committed locally, awaiting PO `push`).
- Changes:
  - `apps/api/src/modules/photos/image-sanitizer.ts`: normalize all JPEG/PNG/WebP uploads to compact WebP (`quality: 82`, `effort: 4`, `smartSubsample: true`, EXIF/GPS stripped).
  - `apps/web/src/app/layout.tsx`: configured `metadataBase` so Next.js emits absolute OpenGraph image URLs for WhatsApp/Telegram/X scrapers.
  - `apps/web/src/lib/public-incident-og.ts`, `apps/web/src/app/incidents/[token]/page.tsx`, `apps/web/src/app/incidents/[token]/opengraph-image.tsx`: dynamic `generateMetadata` (`og:title` / `og:description` / `twitter:card`) and `600×315` PNG map thumbnail (`next/og`, Esri World Street Map tiles + Point/Polygon/LineString severity overlays + vector fallback, `~312 KB`, `X-Robots-Tag: noindex, nofollow`, zero PII/residential/IDs).
  - `apps/web/src/components/incident-share-panel.tsx` & `map/page.tsx`: pre-fill WhatsApp/Telegram/X share message with primary active incident title.
  - `docs/DECISIONS.md` (`D37`), `docs/product/PRD_PHASE4_INCIDENTS.md`.
- Verification: `pnpm --filter @petawarga/web lint`, `typecheck`, `test` (`12` files, `29/29` incl. `public-incident-og.spec.ts`), `env -u NODE_ENV pnpm --filter @petawarga/web build` (`14/14` static + `/incidents/[token]/opengraph-image`), live local render verified (`HTTP 200 image/png`, `312 KB`, `noindex, nofollow`, visually inspected `scratch/og-qa/incident-og-600.png` with zero watermark, synthetic Monas rows cleaned up).

### 2026-12-29 / Lead Software Engineer (AI) / Landing Page Expansion Alignment (Phases 1–4)
- Branch / commit: `main` (on top of `bf5e8f2`, awaiting PO `push`).
- Changes:
  - `apps/web/src/components/marketing/landing-view.tsx` & `apps/web/src/lib/i18n.tsx`: aligned hero copy (`Kenal tetangga, jaga lingkungan.` / `Know your neighbors, protect your area.`), expanded `#cara-kerja` to 4 pillars (homes & facilities + GeoJSON, private families/notes, incident & hazard layer + WhatsApp share, controlled sharing/community), added **"Dua layer terpisah, privasi tetap aman"** privacy-boundary section, and updated `communityDesc` copy.
  - `apps/web/src/components/marketing/village-scene-card.tsx`: added interactive 3rd tab **`Kejadian` / `Incidents`** showcasing clickable flood polygon, collapsed bridge dashed line, and fallen tree point.
  - `apps/web/src/app/layout.tsx`: updated root meta description to reflect both private neighborhood mapping and verified emergency updates.
- Verification: `pnpm --filter @petawarga/web lint`, `typecheck`, `test` (`12/12`, `29/29`), `next build`, Playwright E2E (`2/2` in `5.4s`), `0px` horizontal overflow at `320px`/`360px`/`1280px`/`1440px`, visually inspected `landing-desktop.png`, `landing-incidents-tab-ok.png`, and `landing-mobile-360.png`.
- Incident-First Positioning Follow-Up: switched landing hero & default preview tab to `Kejadian` (`Petakan banjir & akses putus, bagikan cepat ke warga.`), added non-intrusive growth CTA footer on `/incidents/[token]`, and added 1-click `Peta kejadian` (`/map?layer=incidents`) button on `/workspaces`; Playwright E2E `2/2` (`3.7s`, incl. dynamic `<title>` & viral CTA) + visual inspection of `landing-incident-first.png` — **PASS**.

### 2026-12-29 / Lead Software Engineer (AI) / Production Earth-Tone 8-Section Landing Page Redesign
- Branch / commit: `main` (on top of `257df48`; committed locally, awaiting PO `push`).
- Files created/updated:
  - `apps/web/src/components/marketing/landing-icons.tsx`: custom monoline + duotone rounded SVG icon set (`NeighborPinIcon`, `FloodWavePinIcon`, `BrokenBridgeIcon`, `LandslideSlopeIcon`, `FlameHotspotIcon`, `ShareCardRadarIcon`, `PrivacyShieldLockIcon`).
  - `apps/web/src/components/marketing/public-header.tsx` & `apps/web/src/app/globals.css` (`overflow-x: clip` enabling native `position: sticky`): sticky topbar with mobile/desktop quick `Insiden`/`Alerts` link, `ID | EN` switcher, and `Masuk`/`Sign in`.
  - `apps/web/src/components/marketing/village-scene-card.tsx`: 3-mode isometric hero preview (`Suasana kampung | Insiden | Denah`) showing neighbor greeting + live alert pin together, plus clickable `Terverifikasi | Dilaporkan | Selesai` status pills (`prefers-reduced-motion` + pause respected).
  - `apps/web/src/components/marketing/incident-share-simulator.tsx`: interactive 4-category incident & redacted WhatsApp/social snapshot preview (`Banjir`, `Jembatan Roboh`, `Longsor`, `Kebakaran`) with clipboard `Salin preview share` / `Copy share preview`.
  - `apps/web/src/components/marketing/landing-view.tsx`: full 8-section earth-tone landing page (Sticky Topbar, Hero `"Kenal tetangga, sigap satu kampung."`, Dual-Value Strip, Interactive Simulator, 3-Step How It Works, Dark Forest Trust & Privacy Architecture, Accessible FAQ Accordion, Footer) with natural bilingual `ID | EN` copy.
  - `apps/web/e2e/phase1-smoke.spec.ts`: updated landing checks incl. simulator category toggle.
- Verification: `pnpm --filter @petawarga/web lint`, `typecheck`, `test` (`12/12`, `29/29`), `next build`, Playwright E2E (`2/2` in `4.4s`), `0px` overflow across `320/360/390/768/1024/1440px`, sticky header verified (`top: 0` at `scrollY=900`), visually inspected `desktop-id.png`, `desktop-alerts-tab.png`, `desktop-en.png`, `mobile-360.png`. Synthetic Playwright DB rows cleaned up.
- Theme-Flexible Revision: replaced hardcoded earth-tone hex classes across landing components (`landing-view.tsx`, `public-header.tsx`, `village-scene-card.tsx`, `incident-share-simulator.tsx`, `landing-icons.tsx`) with semantic theme tokens (`bg-background`, `bg-surface`, `bg-primary`, `text-accent`, `bg-accent-surface`, `bg-destructive-surface`, `bg-warning-surface`) so `/` adapts automatically to all 5 palettes (incl. Nusantara Clay earth-tone) and Light/Dark modes; re-verified lint, typecheck, `29/29` unit tests, `next build`, Playwright E2E `2/2` (`3.9s`), and 3-theme screenshots (`forest-light.png`, `clay-light.png`, `ocean-dark.png`).
- Typography Readability Audit & Polish: enforced explicit `font-family: var(--font-sans)` (`Geist` + `Geist Mono`) & `16px / 1.55` base in `globals.css`, eliminated all sub-`12px` text (`10.5px`/`11px`/`11.5px` -> `>= 12px`), and raised body/FAQ/CTA scales (`h1` `36px/48px`, `h2` `24px/30px`, lead `16px/17px`, body `14.5px/15px`, FAQ questions `15px/16px`, CTAs `14px/15px`); verified via live Chromium `document.fonts` + DOM computed-size audit (`minVisibleText: 12px`), Playwright E2E `2/2` (`6.5s`), and `0px` overflow across `320`–`1440px`.

### 2026-12-29 / Lead Software Engineer (AI) / Google SSO (OAuth2 + PKCE) & Privacy-Sanitized Google Analytics 4 (`D38`)
- Branch / commit: `main` (committed locally on top of `f47e6a3`, awaiting PO env config & `push`).
- Files and migrations:
  - Migration: `apps/api/src/db/migrations/0018-google-sso.ts` (`GoogleSso1735261200018`: `users.password_hash DROP NOT NULL` + `user_oauth_identities` table with unique provider/subject & user/provider constraints), registered in `data-source.ts` and `app.module.ts`.
  - Backend: `packages/contracts/src/index.ts` (`AuthProvidersConfigDto`), `apps/api/src/common/config/env.ts` (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`), `apps/api/src/modules/auth/entities/user.entity.ts`, `apps/api/src/modules/auth/google-oauth.provider.ts` (PKCE S256, HMAC-signed stateless `pw_google_oauth` cookie, open-redirect sanitizer, `HttpGoogleOAuthClient`), `apps/api/src/modules/auth/auth.service.ts` (`loginOrRegisterWithGoogle` + safe `passwordHash === null` check in `login`), `apps/api/src/modules/auth/auth.controller.ts` (`GET /auth/providers`, `GET /auth/google/start`, `GET /auth/google/callback`), `apps/api/src/modules/auth/auth.module.ts`, `.env.example`.
  - Frontend: `apps/web/next.config.ts` (`NEXT_PUBLIC_GA_MEASUREMENT_ID`), `apps/web/src/lib/api-client.ts` (`getAuthProviders`), `apps/web/src/components/auth/google-sso-button.tsx`, `apps/web/src/app/login/page.tsx` (`<Suspense>` + OAuth `?error=` localized alerts + `<GoogleSsoButton />`), `apps/web/src/app/register/page.tsx` (`<GoogleSsoButton />`), `apps/web/src/lib/analytics.ts` (`isValidGaMeasurementId`, `sanitizeAnalyticsPath`), `apps/web/src/components/google-analytics.tsx`, `apps/web/src/app/layout.tsx`, `apps/web/src/app/privacy/page.tsx`.
  - Tests: `apps/api/test/google-oauth.spec.ts`, `apps/api/test/google-sso.e2e-spec.ts`, `apps/api/test/env.spec.ts`, `apps/web/test/analytics.spec.ts`.
- Commands + actual results:
  - `pnpm db:migrate` (×2): applied `GoogleSso1735261200018`, repeat `No migrations are pending` — **PASS**.
  - `pnpm lint` & `pnpm typecheck` (all 3 packages) — **PASS**.
  - `pnpm test`: `contracts 1/1` (1), `api 15/15` (48 incl. `google-oauth.spec.ts` 4/4 & `env.spec.ts` 4/4), `web 13/13` (31 incl. `analytics.spec.ts` 2/2) — **PASS**.
  - `pnpm test:integration`: `10/10` (12) — **PASS**.
  - `pnpm test:e2e`: **`20/20` files, `41/41` tests in `6.06s`** incl. `google-sso.e2e-spec.ts` (4/4) — **PASS**.
  - `env -u NODE_ENV pnpm build` (`14/14` static pages incl. `/login`, `/register`, `/privacy`) — **PASS**.
  - `pnpm --filter @petawarga/api run build:serverless` + ESM import check (`126` `.mjs` files, **`ESM OK`**) — **PASS**.
  - `pnpm --filter @petawarga/web test:e2e:ui`: Playwright `2/2` (`3.9s`) + live Chromium check on `/register` & `/login?error=google_cancelled` (`390px`) confirming Google SSO CTA link & localized alert banner — **PASS**; synthetic DB rows cleaned.
- External setup required by PO before live Google SSO & GA4 activate in production:
  - Google Cloud Console OAuth 2.0 Web Client with Authorized Redirect URI `https://petawarga-web.vercel.app/api/v1/auth/google/callback` (and `http://localhost:4000/api/v1/auth/google/callback` for local dev).
  - Vercel `petawarga-api`: set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
  - Vercel `petawarga-web`: set `NEXT_PUBLIC_GA_MEASUREMENT_ID` (`G-...`).
- Review outcome / next task: Ready for PO review, env setup, and `push` confirmation (GitHub Actions will auto-apply `0018-google-sso.ts` on Neon and deploy both Vercel projects).

### 2026-12-30 / Lead Software Engineer (AI) / Natural Anti-AI-Slop Copywriting Polish (Landing, Login & Register)
- Branch / commit: `main` (committed locally on top of `b18e3f5`, awaiting PO `push`).
- Changes:
  - `apps/web/src/components/marketing/landing-view.tsx`, `incident-share-simulator.tsx`, `village-scene-card.tsx`: unified consistent `"kamu"` voice across ID copy, removed em-dash (`—`) spam, removed AI clichés (*"bukan sekadar..."*, hero backstory), replaced engineering jargon (`default-deny`, `noindex · TTL`, `opt-in`, `Poligon`, `LineString`, `PWA`, `snapshot`, `Synthetic sample`) with concrete everyday language, and aligned sample share domain to `petawarga-web.vercel.app`.
  - `apps/web/src/app/login/page.tsx`, `apps/web/src/app/register/page.tsx`, `apps/web/src/components/auth/google-sso-button.tsx`, `apps/web/src/lib/i18n.tsx`: replaced leftover dev placeholders (`Warga Sintetis`, `nama@email.test`) with live-ready placeholders (`Nama panggilan atau nama lengkap`, `nama@email.com`), tightened conversion-focused auth copy highlighting 1-click Google SSO, and made the email divider context-aware (`atau daftar pakai email` / `atau masuk pakai email`).
- Verification: `pnpm --filter @petawarga/web lint`, `typecheck`, `test` (`13/13`, `31/31`), `next build` (`14/14` static pages), and Playwright UI E2E (`2/2` in `5.3s`, `0px` overflow at `320`–`1440px`, synthetic DB rows cleaned) — **PASS**.

### 2026-12-30 / Lead Software Engineer (AI) / Opt-in Anonymous Citizen Incident Submissions (Model A / `D39`)
- Branch / commit: `main` (committed locally on top of `86f8009`, awaiting PO `push`).
- Files and migrations:
  - Migration: `apps/api/src/db/migrations/0019-incident-public-submissions.ts` (`IncidentPublicSubmissions1735261200019`: `incident_share_links.allow_public_submissions`, `incident_reports.submitted_via_share_id` + `reporter_label` + nullable `reported_by_user_id`, nullable `incident_photos.uploaded_by_user_id`), registered in `data-source.ts` and `app.module.ts`.
  - Backend & Contracts: `packages/contracts/src/index.ts`, `apps/api/src/modules/incidents/{incidents.dto.ts,incidents.service.ts,incidents.controller.ts}` (`PATCH /workspaces/:id/incident-shares/:shareId`, `POST /public/incidents/:token/submissions` with multipart photo sanitization, honeypot check, rate limiting 5/10m per token & 10/10m per IP, max 20 `REPORTED` queue cap, `actor_user_id: null` audit event).
  - Frontend: `apps/web/src/lib/api-client.ts`, `apps/web/src/components/incident-share-panel.tsx` (opt-in checkbox + live toggle per active link), `apps/web/src/components/incident-detail-sheet.tsx` (`Laporan warga` badge + moderator-only `reporterLabel`), `apps/web/src/components/public-incident-map-view.tsx` (`Laporkan kondisi` drawer with map tap-to-pin, GPS button, optional photo & nickname, honeypot).
  - Tests: `apps/api/test/incidents.e2e-spec.ts` (`I09`), `apps/web/e2e/phase4-incidents.spec.ts` (end-to-end toggle + anonymous submit + moderation gate), `apps/web/test/public-incident-og.spec.ts`.
- Commands + actual results:
  - `pnpm db:migrate` (×2): applied `IncidentPublicSubmissions1735261200019`, repeat `No migrations are pending` — **PASS**.
  - `pnpm lint`, `pnpm typecheck`, `pnpm test` (`1/1`, `48/48`, `31/31`), `pnpm test:integration` (`10/10`, `12/12`), `pnpm test:e2e` (`20/20`, `42/42` incl. `I09`) — **PASS**.
  - `pnpm build` + `build:serverless` (`127` `.mjs`, `ESM OK`) + Playwright UI E2E (`2/2`, incl. anonymous citizen report drawer & moderation gate, `0px` overflow across `360`/`393`/`1280px`) — **PASS**.
- Review outcome / next task: Ready for PO review & `push` confirmation (GitHub Actions will auto-apply `0019-incident-public-submissions.ts` on Neon and deploy both Vercel projects).

### 2026-12-30 / Lead Software Engineer (AI) / Moderator Notifications for Pending Incident Reports (`D40`)
- Branch / commit: `main` (committed locally on top of `6703ae0`, awaiting PO `push`).
- Files and migrations:
  - Migration: `apps/api/src/db/migrations/0020-incident-notifications.ts` (`IncidentNotifications1735261200020`: `workspace_notification_settings`), registered in `data-source.ts` and `app.module.ts`.
  - Backend & Contracts: `packages/contracts/src/index.ts` (`WorkspaceDto.pendingIncidentCount`, `WorkspaceNotificationSettingsDto`, `TestNotificationResultDto`), `apps/api/src/common/config/env.ts` (`TELEGRAM_BOT_TOKEN`), `.env.example`, `apps/api/src/modules/mail/{mail-templates.ts,mail.service.ts}` (`sendIncidentReportAlert`), `apps/api/src/modules/incidents/{incident-notifier.service.ts,incidents.dto.ts,incidents.service.ts,incidents.controller.ts,incidents.module.ts}`, `apps/api/src/modules/workspace/workspace.service.ts` (`pendingIncidentCount` in `listForActor`).
  - Frontend: `apps/web/src/lib/api-client.ts`, `apps/web/src/components/notification-settings-panel.tsx`, `apps/web/src/app/workspaces/[workspaceId]/settings/page.tsx`, `apps/web/src/app/workspaces/page.tsx` (pending badge on `Peta kejadian`), `apps/web/src/app/workspaces/[workspaceId]/map/page.tsx` (live pending moderation alert banner).
  - Tests: `apps/api/test/incident-notifications.e2e-spec.ts` (settings validation, 1-click test dispatch, automatic Email + Telegram delivery on anonymous citizen submission, `pendingIncidentCount` lifecycle).
- Commands + actual results:
  - `pnpm db:migrate` (×2): applied `IncidentNotifications1735261200020`, repeat `No migrations are pending` — **PASS**.
  - `pnpm lint`, `pnpm typecheck`, `pnpm test` (`1/1`, `48/48`, `31/31`), `pnpm test:integration` (`10/10`, `12/12`), `pnpm test:e2e` (**`21/21` files, `43/43` tests in `7.74s`**) — **PASS**.
  - `pnpm build` (`14/14` static pages) + `build:serverless` (`129` `.mjs`, `ESM OK`) + Playwright UI E2E (`2/2` in `8.2s`, synthetic DB rows cleaned) — **PASS**.
- External setup optional for instant push: set `TELEGRAM_BOT_TOKEN` (from `@BotFather`) and/or `MAIL_PROVIDER=brevo` (`SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`) or `MAIL_PROVIDER=resend` on Vercel `petawarga-api`; in-app badges & banners work immediately with zero env setup.
- Brevo SMTP Relay Follow-Up: added `nodemailer@11.4.1` (`@types/nodemailer@8.0.2`), `SmtpMailProvider` (`apps/api/src/modules/mail/smtp-mail.provider.ts`), and `MAIL_PROVIDER=brevo|smtp` support (auto-defaults `smtp-relay.brevo.com:587` when `MAIL_PROVIDER=brevo`); verified `pnpm install --frozen-lockfile`, `pnpm audit` (0 high+), `pnpm peers check` (0), `lint`, `typecheck`, unit `49/49` API + `31/31` Web, E2E `21/21` (`43/43`), `build`, and `build:serverless` (`130` `.mjs`, `ESM OK`).
- Review outcome / next task: Ready for PO review & `push` confirmation (GitHub Actions will auto-apply `0020-incident-notifications.ts` on Neon and deploy both Vercel projects). — **Pushed & deployed live** via run `#52727503545` (commit `979b3a9`, 4/4 jobs green).

### 2026-12-30 / Lead Software Engineer (AI) / UI Design System Enhancement (`D41`: Visual Hierarchy, Spacing, Type Scale, Semantic Color, Mobile Thumb Zone & Micro-Interactions)
- Branch / commit: `main` (on top of `979b3a9`, awaiting PO review & `push` confirmation).
- Status: `in_review` (zero DB migrations, frontend + design docs/harness only).
- Scope & improvements:
  - **Tokens, Spacing, Type Scale & Micro-Interactions**: `apps/web/src/app/globals.css` — added `--pw-surface-muted` (auto-harmonized via `color-mix` across all 5 palettes & Light/Dark), `--pw-success*`, `--pw-shadow-{sm,md,floating}`, `--pw-space-1..12`, `--pw-bottom-nav-height: 64px`; formalized `@layer components` type-scale utilities (`.pw-type-page-title`, `.pw-type-panel-title`, `.pw-type-section-title`, `.pw-type-body`, `.pw-type-label`, `.pw-type-supporting`, `.pw-type-kpi`) and `prefers-reduced-motion`-safe motion utilities (`.pw-pressable`, `.pw-card-interactive`, `.pw-dialog-in`, `.pw-sheet-in`, `.pw-backdrop-in`, `.pw-skeleton`, `.pw-badge-pulse`).
  - **Semantic Color Cleanup**: eliminated remaining hardcoded light-only Tailwind/hex UI classes across `apps/web/src/lib/labels.ts` (`stateBadgeClass`, `recognitionBadgeClass`), `apps/web/src/components/ui/{button.tsx,badge.tsx}`, `apps/web/src/components/{neighborhood-map.tsx,incident-detail-sheet.tsx,public-incident-map-view.tsx}`, and `apps/web/src/app/workspaces/[workspaceId]/map/page.tsx`; added unit regression guard in `apps/web/test/labels.spec.ts`.
  - **Visual Hierarchy & Reusable Primitives**: created `apps/web/src/components/ui/page-header.tsx` (`PageHeader` per `COMPONENT_SPEC.md`) and unified headers across `/workspaces`, `/houses`, `/people`, `/insights`, `/areas`, `/settings`; separated primary vs secondary workspace card actions on `/workspaces`; upgraded `/insights` with semantic icon KPI tiles and a 3-segment color-coded recognition bar (`KNOWN` / `PARTIAL` / `UNKNOWN`); upgraded `AsyncState` with icon tiles & shimmer skeleton, and `login`/`register` error surfaces.
  - **Mobile Thumb Zone (`<= 620px`)**: refactored `apps/web/src/components/layout/app-shell.tsx` to a slim 48px mobile top context bar (Brand + visibility pill + Area quick link + Privacy link) paired with a fixed 5-tab bottom navigation bar (`Peta`, `Rumah`, `Warga`, `Progres`, `Pengaturan`, `64px` + `env(safe-area-inset-bottom)` + active indicator & pending pulse dot); moved `ToastProvider` above bottom nav (`apps/web/test/toast.spec.ts` updated); anchored `ConfirmationDialog` & Create Workspace modal as bottom sheets on mobile; added `44×44px` floating map GPS/Fullscreen controls + mobile bottom-right primary `+ Tambah`/`+ Lapor` FAB + fullscreen mobile bottom tool dock; added sticky bottom-bar `Laporkan kondisi` CTA (`< 640px`, strict single visible button) on `/incidents/[token]`.
  - **Docs synced**: `docs/design/tokens.css`, `docs/design/DESIGN_SYSTEM.md`, `docs/DECISIONS.md` (`D41`), `harness/STATUS.md`.
- Commands + actual results:
  - `pnpm --filter @petawarga/web lint` — **PASS**.
  - `pnpm --filter @petawarga/web typecheck` — **PASS**.
  - `pnpm --filter @petawarga/web test` — **PASS** (`13/13` files, `32/32` tests incl. semantic badge token guard & bottom-nav toast clearance).
  - `env -u NODE_ENV pnpm --filter @petawarga/web build` — **PASS** (`14/14` static pages + dynamic routes).
  - Playwright UI E2E (`PLAYWRIGHT_BASE_URL=http://127.0.0.1:4110 pnpm --filter @petawarga/web test:e2e:ui`) — **PASS (`2/2` in `9.6s`: `phase1-smoke` `2.9s` + `phase4-incidents` `8.7s`)**, `0px` horizontal overflow verified across `320/360/390/768/1024/1440px`.
- Manual visual QA (synthetic fixtures only, screenshots in `scratch/ui-enhance-qa/`):
  - Inspected `workspaces-mobile-light-v2.png`, `map-mobile-light-v2.png`, `insights-mobile-dark-v2.png`, `map-desktop-light-v2.png`.
  - Visual bugs caught & fixed during QA: (1) mobile `PageHeader` flex squeeze fixed via `flex-col sm:flex-row`; (2) `.pw-type-kpi` moved into `@layer components` so Tailwind `text-success` wins on Dark Mode KPI; (3) floating map buttons adjusted to `bottom-14 min-[621px]:bottom-9` to clear wrapped attribution cleanly.
  - Synthetic QA DB rows cleaned (`DELETE 6` workspaces, `DELETE 6` users).
- Review outcome / next task: Ready for PO review and `push` confirmation. — **Pushed & deployed live** via run `#52741795972` (commit `928b44c`, 4/4 jobs green).

### 2026-12-30 / Lead Software Engineer (AI) / Public Shop/Facility Details & Opt-In Multi-Image Photo Gallery (`D42`)
- Branch / commit: `main` (on top of `928b44c`, awaiting PO review & `push` confirmation).
- Status: `in_review`
- Files and migrations:
  - Migration: `apps/api/src/db/migrations/0021-public-share-photo-gallery.ts` (`PublicSharePhotoGallery1735261200021`: `house_photos.public_visible BOOLEAN NOT NULL DEFAULT false` + `CHECK (NOT public_visible OR house_id IS NULL)` + partial index), registered in `data-source.ts` and `app.module.ts`.
  - Contracts: `packages/contracts/src/index.ts` (`MAX_PHOTOS_PER_BUILDING = 10`, `HousePhotoDto.publicVisible`, `PublicSharedPointDto.photoUrls`).
  - API: `apps/api/src/modules/photos/{photos.dto.ts,photos.service.ts,photos.controller.ts}` (10-photo cap, OWNER-only `PATCH /workspaces/:id/photos/:photoId/visibility` strictly rejecting residential/unknown with `422`), `apps/api/src/modules/buildings/buildings.service.ts` (auto-reset `public_visible = false` when reclassified to ineligible types), `apps/api/src/modules/public-share/{public-share.module.ts,public-share.service.ts,public-share.controller.ts}` (`photoUrls` + rate-limited anonymous `GET /api/v1/public/shares/:token/photos/:photoId` with `no-store`, `noindex, nofollow`, `nosniff`, `no-referrer`).
  - Web: `apps/web/src/lib/api-client.ts` (`setPhotoVisibility`), `apps/web/src/components/photos-panel.tsx` (multi-file `<input multiple>` upload with progress & per-photo `Publik`/`Privat` opt-in toggle), `apps/web/src/components/building-profile-panel.tsx` (public-visibility helper & `len/300` counter), `apps/web/src/components/building-detail-sheet.tsx`, `apps/web/src/components/public-share-panel.tsx`, `apps/web/src/components/public-share-view.tsx` (structured Shop/Facility Details card + interactive multi-image gallery with thumbnails & keyboard/touch fullscreen lightbox).
  - Tests: expanded `apps/api/test/public-share.e2e-spec.ts` covering default-private upload, OWNER opt-in gallery, WebP photo streaming + security headers, residential `422`, non-owner `403`, toggle-off `404`, and revoke `404`.
- Commands + actual results:
  - `pnpm db:migrate` (×2): applied `PublicSharePhotoGallery1735261200021`, repeat `No migrations are pending` — **PASS**.
  - `pnpm lint`, `pnpm typecheck`, `pnpm test` (`contracts 1/1`, `api 15/15`, `web 13/13`), `pnpm test:integration` — **PASS**.
  - `pnpm test:e2e`: **`21/21` files, `43/43` tests in `9.41s`** (incl. expanded `public-share.e2e-spec.ts`) — **PASS**.
  - `env -u NODE_ENV pnpm build` (`14/14` static pages), `build:serverless` (`132` `.mjs`, **`ESM OK`**) — **PASS**.
  - Playwright UI E2E (`2/2` in `9.0s`) + live anonymous `/share/[token]` shop gallery QA (`ov360: 0`, `ov1280: 0`, thumbnail switching, lightbox open + `Escape`, zero `contactLabel` leak, screenshots visually inspected in `scratch/shop-gallery-qa/share-shop-{mobile,desktop}.png`, synthetic DB rows cleaned `DELETE 4` / `DELETE 4`) — **PASS**.
- Review outcome / next task: Ready for PO review & `push` confirmation (GitHub Actions will auto-apply `0021-public-share-photo-gallery.ts` on Neon and deploy both Vercel projects).
