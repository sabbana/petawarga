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

## 5. Open External / Product Owner / Legal Gates (BLOCKING Go-Live)

These items cannot be completed or approved solely by local automated tests and must be resolved before marking `PW-11` `done` or deploying to production:

1. **Remote Git repository & CI run:** No Git remote is configured yet (`git remote -v` empty), so `.github/workflows/ci.yml` has not executed remotely.
2. **Interactive Playwright browser E2E & manual mobile QA:** Run full scripted browser flows across `360px` mobile viewport (Chrome/Safari matrix per `D26`) including keyboard navigation, PWA install prompt, offline toggle, and Esri satellite rendering.
3. **Authorized RT 013 bounding box & Overture Maps real extract:** Replace/gate `FakeDiscoveryProvider` with real Overture Maps extract check and verify building footprint density & satellite alignment over the authorized area.
4. **Production infrastructure & providers (`D19`, `D21`, `D22`):**
   - Final street tile host (**Protomaps PMTiles self-host** vs **MapTiler Flex**).
   - Production **object storage adapter** behind `ObjectStorageProvider` (**Garage / S3 / R2** — never MinIO).
   - Hosting, domain, TLS, email provider, and scheduled DB + object storage backup automation.
5. **HTTPS staging smoke test:** Verify `__Host-pw_session` + `Secure` cookie behavior, CORS/Origin, CSP, and real rate limiting behind production proxy (replace in-memory `AuthRateLimiter` before multi-instance scale).
6. **Legal & compliance sign-off (`D25`):**
   - **UU PDP (Law 27/2022)** privacy notice (including third-party map tile requests disclosing viewed area/IP).
   - Data retention & deletion policy review.
   - **OSM ODbL** share-alike posture review for footprint derivatives.
7. **Security reminder:** Confirm the previously pasted ArcGIS API key was deleted/revoked in the dashboard and only the fresh rotated key remains active in `.env`.
