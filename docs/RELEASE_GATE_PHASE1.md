# PetaWarga — Phase 1 Release Gate Audit (`PW-11`)

**Date:** 2026-12-27
**Branch:** `feat/pw-11-release-gate` (base `main` `248f984`)
**Overall Status:** **`BLOCKED` (code & local automated verification ready; awaiting external Product Owner / staging / legal gates)**
**Production Deploy:** **NOT executed and NOT approved** (requires explicit Product Owner sign-off per `AGENTS.md`).

---

## 1. Automated Verification Evidence (PASS)

| Check | Result |
|---|---|
| `pnpm install --frozen-lockfile` | **PASS** (lockfile up to date) |
| `pnpm peers check` | **PASS** (0 peer dependency issues) |
| `pnpm audit --audit-level=high` | **PASS** (0 vulnerabilities) |
| `pnpm lint` (all 3 packages) | **PASS** |
| `pnpm typecheck` (all 3 packages) | **PASS** |
| `pnpm db:migrate` (×2, migrations `0001`–`0009`) | **PASS** (`No migrations are pending`) |
| `pnpm test` | **PASS** (`contracts` 1/1, `api` 16/16, `web` 11/11) |
| `pnpm test:integration` | **PASS** (9 files, 11/11) |
| `pnpm test:e2e` | **PASS** (10 files, 27/27) |
| `env -u NODE_ENV pnpm build` | **PASS** (`contracts`, `api`, `web` 7 static/dynamic routes incl. `/manifest.webmanifest`, `/workspaces/[workspaceId]/insights`) |
| Esri ArcGIS Basemap Styles v2 live check (`NEXT_PUBLIC_ESRI_API_KEY`) | **PASS** (`HTTP 200`, key not logged) |
| Overture Maps STAC root (`https://stac.overturemaps.org/catalog.json`) | **PASS** (latest release `2026-12-16.0`) |

---

## 2. Backup & Restore Drill (Local PostgreSQL 18 + PostGIS 3.7)

Executed against local dev database into isolated database `petawarga_restore_drill` (non-destructive, cleaned up immediately):
- `pg_dump -Fc --no-owner --no-acl`: **PASS** (`60,216` bytes, `2s`)
- `pg_restore --no-owner --no-acl`: **PASS** (`1s`)
- Restored checks:
  - `postgis=3.7 USE_GEOS=1 USE_PROJ=1 USE_STATS=1`
  - `migrations=9` (`0001`–`0009`)
  - All `17` tables restored (`areas`, `building_sources`, `buildings`, `discovery_jobs`, `family_members`, `house_holdings`, `house_notes`, `house_photos`, `house_recognition`, `households`, `houses`, `sessions`, `spatial_ref_sys`, `typeorm_migrations`, `users`, `workspace_members`, `workspaces`)
- Cleanup: temporary DB dropped and dump file deleted.
- Note: Meets `RPO ≤ 24h / RTO ≤ 4h` structurally (`D25`); production scheduled backup automation + **private object storage (photo) backup/restore drill** still required once prod S3/R2/Garage is provisioned.

---

## 3. Security & Privacy Audit (PASS on Code Level)

| Control | Evidence | Status |
|---|---|---|
| No tracked `.env` or secret patterns in git | `git ls-files` + `git grep` scan (AAPT/AKIA/PEM) clean | **PASS** |
| Password hashing | Argon2id (`argon2@0.45.3`), unit verified | **PASS** |
| Session cookies | `httpOnly: true`, `sameSite: 'lax'`, `secure: getCookieSecure()`, `__Host-pw_session` in `production` (`session.helpers.ts`) | **PASS** (HTTPS staging smoke pending) |
| CSRF & Origin protection | `CsrfGuard` on mutating routes; E2E verified `403` | **PASS** |
| Tenant isolation (anti-enumeration) | `WorkspaceAccessGuard` + composite FKs + `404` on foreign IDs across all modules | **PASS** |
| Actor-only notes & recognition (incl. owner) | `author_user_id = actor.userId` in `recognition-notes.service.ts` & `search.service.ts`; integration & E2E verified | **PASS** |
| Photo upload hardening | Magic bytes + `sharp` decode/re-encode strips EXIF/GPS/XMP/IPTC; `422` spoofed SVG / `413` >5 MB; `Cache-Control: private, no-store, max-age=0`, `X-Content-Type-Options: nosniff` | **PASS** |
| PII-free logs | Zero `console.log` in `apps/api/src`; structured request logs carry `trace_id` & outcome only | **PASS** |
| Offline / PWA cache privacy | `apps/web/public/sw.js` caches only `/manifest.webmanifest` & 2 static SVG icons; bypasses `/api/`, query strings, non-GET, authenticated routes/photos (`sw-policy.spec.ts`) | **PASS** |
| Map default device location | Client-only marker & viewport centering; never persisted to backend or `localStorage` | **PASS** |

---

## 4. `P01`–`P11` & `BR-01`–`BR-17` Traceability Summary

- `P01` (Auth, session, private workspace): `PW-02` (`done`)
- `P02` (Area hierarchy, GPS/manual fallback): `PW-03` (`done`) + default device location UX
- `P03` (Map UI, provider attribution, viewport, manual draw): `PW-04` (`done`) + Esri v2 endpoint fix & root env loader
- `P04` (Discovery job, idempotency, dedup, overlap flags): `PW-05` (`done`, `FakeDiscoveryProvider` in CI)
- `P05` (Classification, atomic house creation, ignore/restore/archive): `PW-06` (`done`)
- `P06` (Multiple households, atomic move, non-overlap history, family members): `PW-07` (`done`)
- `P07` (Private notes, personal recognition, single own home, hard delete): `PW-08` (`done`)
- `P08` (Secure house photos, EXIF strip, private headers): `PW-09` (`done`, local disk adapter)
- `P09` (Scoped search, tap result centers map): `PW-09` (`done`)
- `P10` (Insights excluding candidates/archived, `0%` empty): `PW-10` (`done`)
- `P11` (Installable PWA shell, offline warning, mobile/keyboard polish): `PW-10` (`done`)
- `BR-01`–`BR-17`: Implemented for Phase 1 scope (Phase 2/3 sharing/community rules remain gated out; `visibility` lock rejects non-`PRIVATE` modes in Phase 1).

---

## 5. Product Owner Q&A Sign-Off Decisions (2026-12-27 — `D27`–`D30`)

| Item | Product Owner Decision | Status |
|---|---|---|
| Old Esri API key revocation | Confirmed revoked/deleted; rotated key in `.env` verified `HTTP 200` | **RESOLVED** (`D27`) |
| Phase 1 target scope | Local/private staging (personal POC) — **no public/prod deploy** | **RESOLVED** (`D27`) |
| Street basemap & photo storage | Self-hosted **Protomaps PMTiles** + **Cloudflare R2 / AWS S3** (never MinIO) | **RESOLVED** (`D28`) |
| Playwright E2E & Overture bbox | Verify with synthetic bbox first; real RT 013 bbox follows later | **RESOLVED** (`D29`) |
| Git remote & remote CI | Keep local Git for POC; attach GitHub remote when staging is ready | **DEFERRED to staging** (`D29`) |
| UU PDP & ODbL legal posture | Internal `/privacy` notice + retention rules for single-owner POC; **formal legal review mandatory before Phase 2/public** | **POC ACCEPTED / PROD DEFERRED** (`D30`) |

### Immediate Approved POC Readiness Work
1. Add internal `/privacy` notice page disclosing third-party map tiles, client-only GPS, EXIF stripping, actor-only notes/recognition, and retention/deletion policy.
2. Add `S3CompatibleStorageProvider` seam (AWS S3 / Cloudflare R2 via `@aws-sdk/client-s3`) behind `ObjectStorageProvider` (never MinIO).
3. Add & execute Playwright E2E suite on `360px` mobile viewport with synthetic fixtures only.

### Still Blocking Public / Multi-User / Production Rollout
- Attach GitHub remote repository & verify remote GitHub Actions CI.
- Provision real staging/production HTTPS domain, TLS, email provider, Protomaps PMTiles hosting, R2/S3 bucket + scheduled backups, and multi-instance rate limiter.
- Verify authorized RT 013 bounding box & Overture Maps real footprint coverage.
- Complete formal legal sign-off on UU PDP (Law 27/2022) & OSM ODbL Share-Alike before Phase 2 or non-owner access.
