# Release Gate Report — Phase 4: Layer Kejadian & Bencana Publik (`PW-18`–`PW-21`)

Date: `2026-12-29`
Decision Basis: `D36` (`docs/DECISIONS.md`) & `docs/product/PRD_PHASE4_INCIDENTS.md` (`BR-18`–`BR-23`, `I01`–`I08`)
Gate Status: **`BLOCKED`** *(all automated engineering, security, privacy, and mobile UI checks **PASS** with synthetic fixtures; real-world public rollout remains gated on external Product Owner infrastructure & legal sign-offs — specifically **Cloudflare R2** must replace ephemeral `/tmp` storage before emergency evidence photos are used in production!)*

---

## 1. Automated Acceptance Traceability (`I01`–`I08`)

| ID | Requirement (`D36` / `PRD_PHASE4_INCIDENTS.md`) | Automated Proof | Status |
|---|---|---|---|
| **I01** | `EDITOR`/`VIEWER` submissions start as `REPORTED` and stay hidden from public links until `OWNER`/`ADMIN` verifies (`If-Match`) | `apps/api/test/incidents.e2e-spec.ts` | **PASS** |
| **I02** | `OWNER`/`ADMIN` submissions auto-verify (`VERIFIED`) and appear immediately on active public links (works in `PRIVATE`, `SHARED`, and `COMMUNITY`) | `apps/api/test/incidents.e2e-spec.ts` | **PASS** |
| **I03** | Valid `Point`, `Polygon`, and `LineString` WGS84 SRID 4326 geometries accepted; self-intersecting polygons, 1-point lines, out-of-bounds rejected `422` | `apps/api/test/incidents.spec.ts` (5/5) + `incidents.e2e-spec.ts` | **PASS** |
| **I04** | Category default TTL (`FIRE` 24h, `FLOOD` 48h, `FALLEN_TREE`/`ROAD_BLOCKED`/`OTHER` 72h, `LANDSLIDE` 168h, `BRIDGE_COLLAPSE` 720h); expired & `RESOLVED` leave public view immediately but remain in internal `scope=history` | `apps/api/test/incidents.spec.ts` + `incidents.e2e-spec.ts` | **PASS** |
| **I05** | Evidence photos (`≤4 MB`, JPEG/PNG/WebP, max 5/incident) strip EXIF/GPS via `sharp`; `public_visible = false` default (`404` on public proxy until `OWNER`/`ADMIN` opts in); spoofed SVG rejected `422` | `apps/api/test/incidents.e2e-spec.ts` | **PASS** |
| **I06** | Public endpoint `GET /public/incidents/:token` never exposes `workspaceId`, `incidentId`, `userId`, reporter/approver names or emails, or any residential/household/note data (`BR-18`, `BR-20`) | `apps/api/test/incidents.e2e-spec.ts` | **PASS** |
| **I07** | Only `OWNER` can create/list/revoke incident share links (`24h`/`7d`/`30d`, 256-bit SHA-256 hashed token); revoke/expiry invalidates map + photo proxy instantly (`404`); token path redacted in logs (`trace-id.middleware.ts`) | `apps/api/test/incidents.spec.ts` + `incidents.e2e-spec.ts` | **PASS** |
| **I08** | Cross-tenant outsiders receive `404` anti-enumeration across all incident, photo, visibility, and share endpoints | `apps/api/test/incidents.e2e-spec.ts` | **PASS** |

---

## 2. Security, Privacy & Mobile UI Verification Summary

- **Headers on Public Endpoints (`PublicIncidentsController`)**:
  - `GET /public/incidents/:token`: `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, per-IP rate limiting (`60 req/min`).
  - `GET /public/incidents/:token/photos/:photoId`: `Cache-Control: private, no-store, max-age=0`, `X-Robots-Tag: noindex, nofollow`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, per-IP rate limiting (`120 req/min`), active link + active verified incident + `public_visible = true` triple-join guard.
  - `/incidents/[token]` Next.js page metadata: strictly generic title/description + `robots: { index: false, follow: false }` so scrapers never cache dynamic incident details.
- **Database Migration (`0017-incidents.ts`)**:
  - Applied cleanly and verified idempotent (`pnpm db:migrate` ×2 → `No migrations are pending`).
  - Zero foreign keys to `houses`, `households`, `family_members`, `house_notes`, or `house_recognition` (`BR-18`).
- **Build & Test Matrix**:
  - `pnpm lint`: **PASS** (all 3 workspaces)
  - `pnpm typecheck`: **PASS** (all 3 workspaces)
  - `pnpm test`: **PASS** (`contracts` 1/1, `api` 14 files / 43/43, `web` 11 files / 26/26)
  - `pnpm test:integration`: **PASS** (`9` files, `11/11`)
  - `pnpm test:e2e`: **PASS** (`19/19` files, `37/37` tests in `5.55s`)
  - `env -u NODE_ENV pnpm build`: **PASS** (`14/14` static routes + dynamic `/incidents/[token]`)
  - `pnpm --filter @petawarga/api run build:serverless` + ESM import check: **PASS** (`124` `.mjs` files, **`ESM OK`**)
  - `pnpm --filter @petawarga/web test:e2e:ui` (Playwright): **PASS** (`2/2` suites in `3.4s` — `phase1-smoke.spec.ts` + `phase4-incidents.spec.ts`, verifying `0px` horizontal overflow across `320/360/390/393/768/1024/1280/1440px`, Kejadian layer creation, OWNER share link, and zero-cookie anonymous `/incidents/[token]` rendering; synthetic DB rows cleaned up).

---

## 3. External Product Owner Gates Remaining (Blocking Real-World Production Rollout)

1. **Cloudflare R2 Object Storage (`S3_*`) — CRITICAL FOR INCIDENT PHOTOS**: Production API currently falls back to `PHOTO_STORAGE_BACKEND=local` (`/tmp`, ephemeral on Vercel serverless). **Must configure `PHOTO_STORAGE_BACKEND=s3` + `S3_ENDPOINT` + `S3_BUCKET` + credentials before warga upload real emergency photos!**
2. **Distributed Rate Limiter (e.g. Upstash Redis)**: Public endpoints (`/public/incidents/:token` & photo proxy) currently use per-instance in-memory buckets; replace with distributed rate limiting before sharing incident links broadly on social media/WhatsApp groups.
3. **Resend Email Relay (`RESEND_API_KEY`, `MAIL_FROM`)**: Still `noop` in production.
4. **Neon Scheduled Backups & Production Restore Drill**.
5. **Real RT 013 Overture Check & Self-Hosted Protomaps PMTiles** (replacing free public OpenFreeMap for production SLA).
6. **Formal UU PDP (Law 27/2022), OSM ODbL, & Emergency Disclaimer / Moderation SOP Sign-Off** (`D30`, `D33`, `D36`).
