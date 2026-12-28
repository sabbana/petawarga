# Design decision log
Status legend: AGREED = explicit conversation/Product Owner decision; PROPOSED = recommendation pending confirmation.

| ID | Decision | Status |
|---|---|---|
| D01 | Personal Neighborhood Map first; PetaWarga working name | AGREED |
| D02 | Hybrid Mapping: select footprint, draw polygon, drop marker | AGREED |
| D03 | Building Discovery + Manual Mapping; provider candidates not household records | AGREED |
| D04 | Configurable Private / Shared / Community workspace option | AGREED (direction) |
| D05 | Private by default, field/record sharing checks, personal notes and recognition remain private | PROPOSED safety baseline |
| D06 | Next.js TypeScript, NestJS, PostgreSQL/PostGIS, MapLibre GL JS, Terra Draw candidate, Tailwind/shadcn, S3-compatible media (non-MinIO), PWA | PROPOSED (stack pins AGREED via D15/D21) |
| D07 | Modular monolith, pnpm workspace monorepo, TypeORM (`synchronize: false`), SQL migrations for spatial constraints, REST | PROPOSED (tooling AGREED via D15–D18) |
| D08 | Phase 1 private; phase 2 shared; phase 3 closed community. RBAC seam early, no inactive sharing endpoints | PROPOSED rollout |
| D09 | Discovery durable job table with bounded polling/worker; no Redis initially; use DB transaction/locking | PROPOSED |
| D10 | Session cookie with opaque server-side session, CSRF controls (`X-CSRF-Token` + Origin/Sec-Fetch-Site), same-origin reverse proxy | PROPOSED (handshake clarified via D24) |
| D11 | Test provider coverage/license/attribution, cost, imagery age and API limits before production choice | PROPOSED release gate (dev defaults AGREED via D19–D20) |
| D12 | MVP online-first; no offline write queue or public directory | PROPOSED |
| D13 | No real resident data in fixtures; review permission/consent/retention before production | PROPOSED safety baseline (gate AGREED via D25) |
| D14 | Household occupancy history separate, active occupancy uniqueness; sharing requires record approval | PROPOSED |
| D15 | Node.js 26 Active LTS (`26.x`, local `v26.13.1`, EOL 2029-04-30); pinned baseline per `docs/ASSESSMENT.md` §3.2 (`typescript@6.0.3`, `next@16.5.3`, `react@19.3.1`, `@nestjs/*@12.7.6`, `typeorm@1.1.4`, `@nestjs/typeorm@12.0.4`, `pnpm@12.31.0`, `@types/node@26.6.12`, etc.) | AGREED (2026-12-27, Product Owner) |
| D16 | Local dev DB: native macOS Homebrew `postgresql@18` (`18.7`) + `postgis` (`3.7.1`) — Homebrew's `postgis 3.7.1` bottle targets PG 18/19, not PG 17; CI/Linux uses `postgis/postgis:18-3.7` | AGREED (2026-12-27, Product Owner; PG 18 alignment discovered during PW-01 install) |
| D17 | Backend API DTO validation uses `class-validator` + `class-transformer`; API module format is **CommonJS (CJS)**; test runner is **Vitest** (unit & integration, web + API) + **Playwright** (E2E UI) | AGREED (2026-12-27, Product Owner) |
| D18 | Initialize local Git repo (`main` + feature branch per task) and add `.github/pull_request_template.md` | AGREED (2026-12-27, Product Owner) |
| D19 | Map basemap providers: Dev uses **OpenFreeMap** (street) + optional **Esri World Imagery** (satellite if API key provided); prod gate (`PW-11`) evaluates self-hosted **Protomaps PMTiles** or **MapTiler Flex** | AGREED (2026-12-27, Product Owner) |
| D20 | Building footprint discovery: CI uses deterministic **`FakeDiscoveryProvider`**; dev/prod target is **Overture Maps** (monthly regional extract + per-feature attribution check) | AGREED (2026-12-27, Product Owner) |
| D21 | Object storage (replacing retired MinIO): local/self-host **Garage**; prod private **AWS S3 (`ap-southeast-3` Jakarta)** or **Cloudflare R2** (needed at `PW-09`) | AGREED (2026-12-27, Product Owner) |
| D22 | Phase 1 runs local/private without email verification first; hosting/domain/TLS and email provider (Resend/SMTP) selected before `PW-11` gate | AGREED (2026-12-27, Product Owner) |
| D23 | Operational caps & security defaults: area max `4 km²` (warn >`1 km²`), polygon max `500` vertices, viewport max `0.02° × 0.02°` / `500` buildings, discovery max `10` pages / `500` candidates / `3` retries / `30s` req timeout / `5m` lease, photo max `10 MB` upload / `2048px` max edge / `10` per building / WebP re-encode, session TTL `14d` (14 hari) sliding / `30d` (30 hari) absolute, password min `10` chars + Argon2id, pagination default `25` max `100` | AGREED (2026-12-27, Product Owner) |
| D24 | Schema & API clarifications `C1`–`C10` resolved per `docs/ASSESSMENT.md` §6 (`building_photos` on registered buildings, `overlap_status` field for `BR-04`, `btree_gist` + `[start_on, end_on)` half-open interval for `house_holdings`, dependency matrix for reclassification, missing endpoints listed in `C6`, signed-URL/proxy separation + `X-CSRF-Token`, foreign-ID `404` anti-enumeration, explicit hard-delete vs soft-archive matrix, single nullable primary `area_id` in Phase 1) | AGREED (2026-12-27, Product Owner) |
| D25 | Legal/privacy & ops gate before real resident data enters staging/prod (`PW-11`): UU PDP (Law 27/2022) + ODbL Share-Alike review, retention & deletion SLA `≤ 72h`; backup daily encrypted, `RPO ≤ 24h`, `RTO ≤ 4h`, quarterly restore drill | AGREED (2026-12-27, Product Owner) |
| D26 | Browser/device support: latest 2 versions of Chrome/Safari/Firefox/Edge, 360px mobile baseline, non-map list fallback when WebGL is unavailable | AGREED (2026-12-27, Product Owner) |
| D27 | Phase 1 target deployment is **local/private staging (personal POC)** first — no public/production deploy yet. Old Esri API key exposed in chat confirmed revoked/deleted; only the rotated active key remains in `.env` (`HTTP 200` verified) | AGREED (2026-12-27, Product Owner) |
| D28 | Production basemap & storage choices confirmed: self-hosted **Protomaps PMTiles** (daily OSM, highest privacy) + **Cloudflare R2 / AWS S3** compatible object storage for private house photos (never MinIO) | AGREED (2026-12-27, Product Owner) |
| D29 | Phase 1 personal POC keeps local Git only (no remote yet; attach GitHub remote when staging is ready) and verifies Playwright E2E + Overture Maps against synthetic bbox first (real RT 013 bbox follows later) | AGREED (2026-12-27, Product Owner) |
| D30 | UU PDP (Law 27/2022) & OSM ODbL posture for Phase 1 personal POC (single owner, no third-party access): publish internal `/privacy` notice + explicit retention/deletion SLA (`≤72h` request); **formal legal review remains mandatory before Phase 2 or any public/multi-user rollout** | AGREED (2026-12-27, Product Owner) |
| D31 | Extend non-residential registered buildings (`COMMERCIAL`, `RELIGIOUS`, `PUBLIC_FACILITY`, `EDUCATION`, `STORAGE`, `OTHER`, `UNKNOWN`) with optional `building_profiles` (`category_subtype`, `operational_status`, `operating_hours`, `contact_label`, `short_description`), building-level private photos & author-only notes (`0010-building-profiles.ts`), separate `buildingTypeCounts` in `/insights/summary` (keeping `% Rumah Dikenal` strictly `RESIDENTIAL`-only per `BR-10`), and `PW-RECLASSIFY-CONFIRM-REQUIRED` flow to archive empty `RESIDENTIAL` houses cleanly via confirmation | AGREED (2026-12-27, Product Owner) |
| D32 | Phase 1 Gate Path B selected: close external Phase 1 gates (GitHub remote `https://github.com/sabbana/petawarga` + CI, staging HTTPS, RT 013 Overture check, formal UU PDP & ODbL legal review) before starting Phase 2 (`PW-12`) | AGREED (2026-12-27, Product Owner) |
| D33 | Product Owner explicitly authorized proceeding to Phase 2 (`PW-12` — Shared workspace & invitation lifecycle) in local development using **synthetic fixtures only**. External Phase 1 gates (GitHub Actions CI check, HTTPS staging smoke, RT 013 Overture extract, prod Protomaps/R2/TLS/email/backup, formal UU PDP & ODbL legal review) remain **OPEN** and strictly block real resident/multi-user/production rollout | AGREED (2026-12-27, Product Owner) |
| D34 | Explicit narrow exception for **public share links of non-residential registered points only** (`COMMERCIAL`, `RELIGIOUS`, `PUBLIC_FACILITY`, `EDUCATION`, `STORAGE`, `OTHER`). `OWNER`-only opt-in per building; 256-bit opaque random token stored as SHA-256 hash (`public_share_links`), expiring (`7` or `30` days), immediately revocable, audited (`public_share.created` / `public_share.revoked`), `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`, generic Open Graph metadata. Strictly **excludes** `RESIDENTIAL`, `UNKNOWN`, `CANDIDATE`, `IGNORED`, `isHome`, personal notes, recognition, households, family members, `contactLabel`, private photos, and internal `workspaceId`/`buildingId`. `BR-13` keeps full ban on anonymous access to residential/personal data. Merged `PW-13` (`feat/pw-13-sharing-policy`) to `main` first; implemented on `feat/public-non-residential-share` | AGREED (2026-12-28, Product Owner) |
| D35 | Deployment architecture for **Vercel + Neon Postgres + Cloudflare R2 + Resend** (superseding `D22` no-email Phase 1 default where `MAIL_PROVIDER=resend` is configured): (1) **2 Vercel projects** from monorepo (`apps/web` + `apps/api`) with same-origin `/api/v1/*` rewrites; (2) **Resend** email relay (`MailService` port + `ResendMailProvider` + `Log/Noop` dev/test provider) covering `SHARED` workspace invitations (when email provided), password reset (SHA-256 hashed single-use token, 30m TTL, revokes all sessions), and email verification (SHA-256 hashed single-use token, 24h TTL); (3) **Lower `MAX_PHOTO_BYTES` from 5 MB to 4 MB** to stay under Vercel Serverless 4.5 MB request body limit; (4) Support `DATABASE_DIRECT_URL` for Neon migrations alongside pooled `DATABASE_URL`; (5) Merge `feat/public-non-residential-share` to `main` first, implement on `feat/deploy-vercel-neon-r2-resend`. Formal UU PDP & ODbL legal review (`D30`/`D33`) remains mandatory before real resident/public production data | AGREED (2026-12-28, Product Owner) |

## Approved decision updates (PW-00 Q&A — 2026-12-27)
| Ref | Decision Summary | Approver | Date | Affected Tasks |
|---|---|---|---|---|
| OD-01 | Node.js 26 Active LTS + `ASSESSMENT.md` §3.2 pins (`@types/node@26.6.12`, `typescript@6.0.3`, etc.) | Product Owner | 2026-12-27 | PW-01, CI |
| OD-02 | Native local DB & Homebrew `postgresql@18` + `postgis` (`3.7.1`); CI keeps `postgis/postgis:18-3.7` | Product Owner | 2026-12-27 | PW-01, CI |
| OD-03 | `class-validator` (API DTOs), **CommonJS (CJS)** API module format, **Vitest** (unit/integration) + **Playwright** (E2E UI) | Product Owner | 2026-12-27 | PW-01, all |
| OD-04 | `git init` locally, `main` + feature branch per task, add `.github/pull_request_template.md` | Product Owner | 2026-12-27 | PW-01 |
| OD-05 | Dev: OpenFreeMap + optional Esri World Imagery; prod gate `PW-11`: Protomaps self-host / MapTiler Flex | Product Owner | 2026-12-27 | PW-04, PW-11 |
| OD-06 | CI: `FakeDiscoveryProvider`; dev/prod target: Overture Maps monthly regional extract | Product Owner | 2026-12-27 | PW-05, PW-11 |
| OD-07 | Local: Garage; prod: private AWS S3 (`ap-southeast-3`) or Cloudflare R2 (no MinIO) | Product Owner | 2026-12-27 | PW-09, PW-11 |
| OD-08 | Phase 1 local/private without email verification; select hosting/domain/email provider before `PW-11` | Product Owner | 2026-12-27 | PW-02, PW-11 |
| OD-09 | Operational caps & security defaults (D23) | Product Owner | 2026-12-27 | PW-02..PW-10 |
| OD-10 | Schema/API clarifications `C1`–`C10` (D24) | Product Owner | 2026-12-27 | PW-02..PW-09 |
| OD-11 | UU PDP + ODbL review gate & daily backup / RPO ≤ 24h / RTO ≤ 4h (D25) | Product Owner | 2026-12-27 | PW-11 |
| OD-12 | Latest 2 versions Chrome/Safari/Firefox/Edge, 360px mobile, non-map fallback (D26) | Product Owner | 2026-12-27 | PW-04, PW-10 |

## Remaining future gates (deferred to later tasks)
- Authorized RT 013 bounding box / coverage & satellite imagery recency check (before real neighborhood rollout).
- Attach GitHub remote repository & run `.github/workflows/ci.yml` + HTTPS staging smoke (`__Host-pw_session`, multi-instance rate limiter).
- Provision production hosting/domain/TLS, email provider, self-hosted Protomaps PMTiles archive, and Cloudflare R2/S3 bucket credentials + scheduled backup job.
- Formal legal sign-off on ODbL Share-Alike & UU PDP (Law 27/2022) mandatory before Phase 2 or any non-owner/public access.
- Completed verifications: `argon2@0.45.3` & `sharp@0.35.6` native ARM64 Node 26 builds verified (`PW-02` / `PW-09`); old Esri key revoked (`D27`).
