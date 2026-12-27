# PetaWarga — Project Assessment (Task PW-00)

- **Date:** 2026-12-27 (UTC+7 / Asia/Jakarta)
- **Author:** Lead Software Engineer (AI agent)
- **Task:** `PW-00` — Assessment: repo, stack, providers, privacy, deployment, decisions
- **Status:** `done` — **Approved by Product Owner on `2026-12-27` (`OD-01`–`OD-12` resolved in `docs/DECISIONS.md`, `D15`–`D26`). `PW-01` authorized.**
- **Application code written:** None (assessment & harness updates only)
- **Synthetic data policy:** No real resident coordinates, names, or personal records were accessed or used in any POC.

---

## 1. Executive Summary

PetaWarga's product vision, domain model, business rules (`BR-01`–`BR-17`), and modular monolith architecture are **sound and feasible** for a Phase 1 private neighborhood map MVP. However, live validation performed on `2026-12-27` surfaced **six critical technical/operational blockers** and **several cross-document inconsistencies** that must be resolved before starting `PW-01`:

1. **Repository & Local Tooling Gaps:** Workspace is **not yet initialized as a Git repository**, `.github/` referenced in `README.md` does **not** exist, and local machine lacks `pnpm`, `docker`, `psql`, and `gh` (default `node` is `v20.19.6`, though `v22.16.0`, `v24.13.0`, and `v26.13.1` are present in `~/.nvm`).
2. **Node.js 22 EOL Risk (D15):** `D15` proposes Node 22 LTS, which reaches **EOL on 2027-04-30** (~4 months from baseline). Recommend **Node 24 LTS (`v24.13.0` local / `24.x`, EOL 2028-04-30)** (or Node 26 Active LTS, EOL 2029-04-30).
3. **TypeScript 7 Peer Dependency Conflict:** `typescript@latest` is `7.1.2`, which **breaks** both `eslint-config-next@16.5.3` and `typescript-eslint@8.77.0` (both require `>=4.8.4 <6.1.0`). Must pin **`typescript@6.0.3`**.
4. **PostGIS Docker Image Architecture on Apple Silicon:** Official `postgis/postgis:17-3.7`, `17-3.7-alpine`, and `18-3.7` publish **`linux/amd64` only** (verified via Docker Hub API), whereas the dev machine is `arm64` macOS. Needs explicit local DB strategy (emulation, multi-arch image, or native Homebrew `postgresql@17` + `postgis`).
5. **MinIO Community Edition Retirement:** Upstream MinIO stopped publishing official `minio/minio` Docker images (Oct 2025) and archived its GitHub repo (early 2026). Do **not** use `minio/minio` in Compose; select **Garage**, **SeaweedFS**, or managed **Cloudflare R2 / S3** instead.
6. **Provider Selection, License & RT 013 Coverage Unverified (D11):** Synthetic public-landmark POC confirmed live connectivity for Overpass API, Overture Maps STAC (`2026-12-16.0`), and OpenFreeMap (`HTTP/2 200`), **but actual RT 013 coverage, ODbL Share-Alike legal posture, satellite imagery licensing/recency, and hosting/email providers require explicit Product Owner approval.**

---

## 2. Repository & Local Environment Inspection

### 2.1 Files Present (Starter Pack Baseline)
All referenced starter-pack documentation exists and was reviewed in full:
- `AGENTS.md`, `README.md`
- `docs/DECISIONS.md`, `docs/BACKLOG.md`
- `docs/product/PRD.md`, `docs/product/BUSINESS_RULES.md`
- `docs/architecture/ARCHITECTURE.md`, `docs/architecture/DATA_MODEL.md`, `docs/architecture/API_CONTRACT.md`
- `docs/engineering/STANDARDS.md`
- `docs/superpowers/plans/2026-12-27-foundation.md`
- `harness/STATUS.md`, `harness/tasks.json`, `harness/QA_CHECKLIST.md`
- `prompts/AGENT_PROMPTS.md`

**Discrepancies found:**
- `.github/` (described in `README.md` as "`.github/: template pull request.`") is **missing**.
- No `.git/` directory exists (`git status` fails with `fatal: not a git repository`). A branch strategy and initial commit cannot be executed until `git init` is performed/approved.
- `docs/superpowers/plans/2026-12-27-foundation.md` references `superpowers:subagent-driven-development` and `superpowers:executing-plans` skills, which are not installed in this environment (non-blocking; checklist itself is executable).

### 2.2 Local Tooling Audit (Verified 2026-12-27)
| Tool | Status / Version | Assessment Impact |
|---|---|---|
| OS / Arch | macOS Darwin 25.6.0, `arm64` (Apple Silicon) | Matters for PostGIS container arch & native addons (`argon2`, `sharp`) |
| `node` (active) | `v20.19.6` | Below Node 22/24 baseline; switch via `nvm` |
| `nvm` installed versions | `v20.19.6`, `v22.16.0`, `v24.13.0`, `v26.13.1` (+ older) | **Node 24 LTS (`v24.13.0`) already available** |
| `npm` | `11.9.0` | OK (used for registry queries) |
| `corepack` | `0.34.1` | Can bootstrap pinned `pnpm` without global install |
| `pnpm` | **NOT INSTALLED** | Needed before `PW-01` (via `corepack enable` / `pnpm` install) |
| `yarn` | `1.22.22` | Unused (D07 proposes pnpm) |
| `docker` / Compose | **NOT INSTALLED** | Blocks Compose-based local PostGIS in `PW-01` unless installed (Docker Desktop/OrbStack/Colima) or native Homebrew Postgres/PostGIS used |
| `psql` | **NOT INSTALLED** | Optional locally; useful for DB inspection & backup drills |
| `brew` | `/opt/homebrew/bin/brew` | `postgresql@17` (`17.12`, keg-only) and `postgis` (`3.7.1`) are bottled & available |
| `git` | `2.50.1 (Apple Git-155)` | Available; repo not initialized |
| `gh` | **NOT INSTALLED** | Optional (CI/PR CLI) |
| `python3` | `3.9.6` | OK for helper scripts |

---

## 3. Technology Stack & Dependency Version Validation

All versions below were queried live from the npm registry (`npm view`), Docker Hub API, and official release schedules on `2026-12-27`.

### 3.1 Node.js Runtime Lifecycle (Re-evaluating D15)
| Line | Codename | Active LTS Start | Maintenance Start | EOL | Local nvm | Recommendation |
|---|---|---|---|---|---|---|
| Node 22 | Jod | 2024-10-29 | 2025-10-21 | **2027-04-30** | `v22.16.0` | **Not recommended** (~4 months left before EOL) |
| Node 24 | Krypton | 2025-10-28 | 2026-10-20 | **2028-04-30** | `v24.13.0` | **Recommended baseline** (mature, 16 mo left, installed locally) |
| Node 26 | Lithium | 2026-10-28 | 2027-10-20 | **2029-04-30** | `v26.13.1` | Viable alternative (longest support; verify `argon2`/`sharp` ARM64 prebuilds in `PW-01`) |

### 3.2 Recommended Pinned Package Baseline (Candidate for Approval)
| Layer | Package | Verified Version | Peer / Engine Notes |
|---|---|---|---|
| Package manager | `pnpm` | `12.31.0` | Pin in root `packageManager` field via Corepack |
| Language | `typescript` | **`6.0.3`** (NOT `7.1.2`) | **`eslint-config-next@16.5.3` and `typescript-eslint@8.77.0` require `>=4.8.4 <6.1.0`** |
| Frontend framework | `next` | `16.5.3` | Node `>=20.9.0`; React 18.2/19.x peer |
| UI runtime | `react` / `react-dom` | `19.3.1` | Compatible with `next@16.5.3` |
| Styling / UI | `tailwindcss` | `4.3.5` | PostCSS/CSS-first v4 config |
| Component CLI | `shadcn` | `4.24.1` | Copies accessible Radix/Tailwind primitives into repo |
| Map renderer | `maplibre-gl` | `6.23.1` | Check React SSR dynamic import (`ssr: false`) |
| Map drawing | `terra-draw` | `1.42.1` | Active; MIT |
| Terra Draw adapter | `terra-draw-maplibre-gl-adapter` | `1.5.0` | Peer: `terra-draw ^1.0.0`, `maplibre-gl >=4` |
| PWA (PW-10) | Native `app/manifest.ts` + minimal SW (or `@serwist/next@9.6.0`) | `9.6.0` (if used) | Prefer explicit static-shell-only SW to avoid caching personal API data |
| Backend framework | `@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express` | `12.7.6` | Node `>=20`; supports TS 6/7; note `@nestjs/core@11.2.15` exists as fallback if CJS/ecosystem issues arise |
| Nest CLI / Swagger | `@nestjs/cli` / `@nestjs/swagger` | `12.1.0` / `12.2.0` | `@nestjs/cli` Node `>=20.11`; Swagger supports TS `^5.5 \|\| ^6.0 \|\| ^7.0` |
| ORM | `typeorm` | `1.1.4` | Node `^20.19.0 \|\| ^22.13.0 \|\| >=24.11.0`; **`synchronize: false`** strictly |
| Nest TypeORM bridge | `@nestjs/typeorm` | `12.0.4` | Peer: `typeorm ^0.3.0 \|\| ^1.0.0-dev`, `@nestjs/core ^10 \|\| ^11 \|\| ^12` (fixes old TypeORM 1.0 `Connection` crash) |
| PG driver | `pg` | `8.23.1` | Peer satisfied (`^8.5.1`) |
| Validation | `zod` (contracts) / `class-validator` + `class-transformer` (API) | `4.6.7` / `0.15.1` + `0.5.1` | **Decision needed:** choose single validation path (e.g. Zod in `packages/contracts` shared by web + API vs `class-validator` DTOs) to avoid drift |
| Password hashing | `argon2` | `0.45.3` | Native addon (verify ARM64 macOS & Linux CI prebuilds); Argon2id default |
| Image processing | `sharp` | `0.35.6` | Re-encode & strip EXIF GPS metadata (PW-09, `BR-12`) |
| S3 SDK | `@aws-sdk/client-s3` | `3.1197.0` | Compatible with Garage, SeaweedFS, R2, AWS S3 |
| Linting / Formatting | `eslint` / `typescript-eslint` / `eslint-config-next` / `prettier` | `10.17.0` / `8.77.0` / `16.5.3` / `3.10.3` | Confirm `eslint-config-next@16.5.3` + `eslint@10.17.0` compatibility in `PW-01` (peer allows `>=9.0.0`) |
| Testing | `vitest` / `jest` / `@playwright/test` | `5.1.2` / `30.5.2` / `1.66.1` | **Decision needed:** standardize on `vitest` across monorepo vs `jest` for NestJS + `vitest` for web |
| Types | `@types/node` / `@types/pg` / `@types/geojson` / `@types/express` | `26.6.12` / `8.23.1` / `7946.0.16` / `5.0.6` | Updated to `@types/node@26.6.12` to match approved Node.js 26 (`D15`) |

> **Critical TS 6 / NestJS 12 Note:** TypeScript 6.0 deprecates/tightens defaults like `baseUrl` and empty `types` array. NestJS 12 emphasizes ESM support while TypeORM decorators + `reflect-metadata` historically favor CJS or carefully configured `tsc`/`swc` emit. **Module format (`ESM` vs `CJS`) and compiler (`tsc` vs `swc`) must be verified explicitly in `PW-01` Task 1.**

### 3.3 Database & Object Storage Validation
- **PostgreSQL + PostGIS:**
  - Verified Docker Hub tags: `postgis/postgis:17-3.7`, `17-3.7-alpine`, `18-3.7`, `16-3.7` (also Homebrew `postgresql@17` `17.12` + `postgis` `3.7.1`).
  - **Breaking change in PostGIS 3.7:** `address_standardizer` and `postgis_tiger_geocoder` are no longer bundled — **no impact** on PetaWarga.
  - **Architecture warning:** All checked official `postgis/postgis` tags (`17-3.7`, `17-3.7-alpine`, `18-3.7`) publish **`linux/amd64` only**. On Apple Silicon (`arm64`):
    - Option A: Pin `postgis/postgis:17-3.7` with `platform: linux/amd64` in Compose (Rosetta/QEMU emulation on Mac; native in `ubuntu-latest` CI).
    - Option B: Install native Homebrew `postgresql@17` + `postgis` for local dev, keeping `postgis/postgis:17-3.7` in CI/Linux prod.
    - Option C: Build a thin multi-arch image from `postgres:17` + apt `postgresql-17-postgis-3`.
  - **Extension gap:** `DATA_MODEL.md` / `BR-08` require non-overlapping `house_holdings` date ranges — recommend enabling **`btree_gist`** alongside `postgis` in migrations (see Section 6, `C3`).
- **Private S3-Compatible Object Storage (for PW-09):**
  - **WARNING — Do NOT adopt `minio/minio`:** MinIO stripped community console/admin features (May 2025), halted official Docker images & binaries (Oct 2025), and archived its GitHub repo in read-only maintenance mode (early 2026). Unpatched CVEs affect the last community build.
  - **Recommended alternatives:**
    - *Local / self-hosted:* **Garage** (Rust, AGPLv3, tiny RAM footprint, active) or **SeaweedFS** (Apache 2.0, active).
    - *Managed production:* **Cloudflare R2** (S3-compatible, zero egress fees) or **AWS S3** (private bucket, Singapore `ap-southeast-1` / Jakarta `ap-southeast-3` region for latency & Indonesia data residency considerations).

---

## 4. Map Tiles, Satellite Imagery & Building Footprint Provider Comparison

> Per `DECISIONS.md` (`D11`) and `AGENTS.md`, **no provider is approved yet.** Coverage of actual RT 013 was **not** queried to avoid accessing real private residence coordinates without authorization.

### 4.1 Street Vector Basemap Providers
| Provider | License / Commercial Use | Free Tier / Pricing | Attribution | Caching / Limits / Privacy |
|---|---|---|---|---|
| **OpenFreeMap** *(POC verified `HTTP/2 200`)* | MIT styles/code; OSM ODbL data; commercial OK | Free public CDN (sponsored) | Auto in MapLibre: `OpenFreeMap © OpenMapTiles Data from OpenStreetMap` | No SLA; max 3,000 tiles / 50 MB offline download; reveals viewed tile coords to Cloudflare/host |
| **Protomaps (PMTiles)** | BSD/open-source; OSM ODbL data; commercial OK | Self-host ~$5/mo (object store + CDN); hosted demo soft limit ~1M req/mo | `© OpenStreetMap` + ODbL link | **Best privacy option** when self-hosted (zero third-party tile logging of viewed areas); zero vendor lock-in |
| **MapTiler** | Proprietary SaaS | Free: **non-commercial/PoC ONLY** (5k sessions / 100k req/mo); Flex: **$30/mo** (commercial, 25k sessions / 500k req) | `© MapTiler © OpenStreetMap contributors` (+ logo on free) | Hard pause on free limit breach; no scraping/redistribution |
| **CARTO Basemaps** | Proprietary ToS | Non-comm: 5M req/mo free; Comm: 1M req/mo free, then ~$500/mo | CARTO + OSM | API key per customer; steep jump after free commercial tier |
| **Mapbox** | Proprietary ToS | Free tier (map loads); pay-as-you-go after | Mapbox logo + `© Mapbox © OpenStreetMap` | Strict bans on caching, proxying, or mixing with competing APIs; commercial vertical caveats |

**Recommendation (Street):** Use **OpenFreeMap** for local dev/Phase 1 early testing (zero cost, zero key, verified live), and evaluate **self-hosted Protomaps PMTiles** (Indonesia extract) or **MapTiler Flex** before Phase 1 production release gate (`PW-11`).

### 4.2 Satellite Imagery Providers
`OpenFreeMap` and `Protomaps` do **not** supply global high-resolution satellite imagery.

| Provider | License / Commercial Use | Free Tier / Pricing | Attribution | Notes / Risks |
|---|---|---|---|---|
| **Esri ArcGIS Location Platform (`World Imagery`)** | Commercial explicitly permitted via free developer account + API key | **2,000,000 tiles/mo free**, then $0.15 / 1k tiles (or 1k free sessions/mo) | Mandatory `"Powered by Esri"` + dynamic copyright layer (`@esri/maplibre-arcgis`) | Must validate actual zoom/resolution & imagery age over authorized RT 013 area; no unauthenticated tile scraping |
| **MapTiler Satellite** | Commercial requires Flex ($30/mo+) | Free tier non-commercial only (older/lower-res datasets possible) | `© MapTiler` + imagery credit | Simple unified stack if already paying for MapTiler street tiles |
| **Mapbox Satellite** | Proprietary ToS | Monthly free tier, then usage-based | Mapbox logo + copyright | Restrictive caching/ToS |

**Recommendation (Satellite):** Evaluate **Esri ArcGIS Location Platform (World Imagery)** with `@esri/maplibre-arcgis` for optional satellite toggle (`PW-04`), subject to PO account creation, Terms review, and imagery-age check on the authorized area. Keep street-only fallback working cleanly if satellite key is absent or quota exhausted.

### 4.3 Building Footprint Discovery Providers (`BuildingDiscoveryProvider` port)
| Provider | Indonesia Coverage | License & Share-Alike Risk | Stable External ID | API / Delivery Mode | Rate Limits / Cost |
|---|---|---|---|---|---|
| **OpenStreetMap (Overpass API)** *(synthetic POC verified)* | Variable: strong in cities/central areas, patchy in dense RT/kampung | **ODbL 1.0 (Share-Alike)** — legal review required on derived vs collective DB when users edit geometries/link PII | Yes: `way/<id>` or `relation/<id>` | Live HTTP query (`overpass-api.de`) | Free donated infra: ~100 req/day guideline for automated apps, `User-Agent` required, `429` backoff; **not safe for heavy prod without self-hosted Overpass** |
| **Overture Maps Foundation** (`buildings` theme; *STAC verified `2026-12-16.0`*) | **Very strong** (conflates OSM + Google Open Buildings + Microsoft ML) | CDLA Permissive v2.0 structure; **per-feature upstream attribution** (OSM ODbL / Google CC-BY 4.0 / Microsoft CDLA v2.0) | **Yes: GERS ID** (tracked across releases via IoU > 0.5 matching) | **Monthly GeoParquet on AWS S3 / Azure Blob** (NOT REST API); query via DuckDB HTTP range or pre-ingest Indonesia extract into PostGIS | Free open data (S3 egress/compute cost if queried directly; low if cached regional extract refreshed monthly) |
| **Google Open Buildings v3** | Excellent across SE Asia / Indonesia | **CC-BY 4.0** (no Share-Alike) | Weak (Plus Codes / geometry hash; no cross-release registry) | Static bulk download / Earth Engine | Free; heavy ingestion effort |
| **Microsoft Global ML Building Footprints** | Extensive across Indonesia | **CDLA Permissive v2.0** (no Share-Alike) | Weak (Quadkey tiles; no cross-release registry) | Static bulk download | Free; heavy ingestion effort |

### 4.4 Synthetic Footprint POC Evidence (Executed 2026-12-27)
Per `AGENTS.md` / `prompts/AGENT_PROMPTS.md`, **only a public civic landmark bounding box** was used (Monas park area, Jakarta: `bbox -6.178, 106.824, -6.173, 106.830` — zero private residences).

1. **Overpass API POC (`https://overpass-api.de/api/interpreter`):**
   - Query: `[out:json][timeout:15];way["building"](-6.178,106.824,-6.173,106.830);out geom 5;`
   - Result: **Succeeded** — `elements_returned: 5`, `osm3s_timestamp_osm_base: 2026-12-27T01:57:41Z`.
   - Sample returned features:
     - `way/201183545` (`building=yes`, 9 vertices)
     - `way/492902518` (`building=yes`, 14 vertices)
     - `way/492910627` (`building=yes`, 5 vertices)
   - Note: Real RT/residential coverage density and `relation` multipolygon buildings remain unverified until PO supplies an authorized test area.
2. **Overture Maps STAC Catalog POC (`https://stac.overturemaps.org/catalog.json`):**
   - Result: **Succeeded** — `title: Overture Releases`, `latest: 2026-12-16.0`, `links_count: 7`.
   - Note: Direct GeoParquet S3 read via DuckDB (`@duckdb/node-api@2.0.1-r.2` is pre-release `r.2`) was **not** executed in `PW-00`; test in a dedicated spike once Overture vs Overpass direction is chosen.
3. **OpenFreeMap Style POC (`https://tiles.openfreemap.org/styles/liberty`):**
   - Result: **Succeeded** — `HTTP/2 200`, `content-type: application/json`, `server: cloudflare`, `cache-control: public, max-age=86400`, `access-control-allow-origin: *`.

**Recommendation (Footprint Discovery):**
- **Development / CI:** Deterministic `FakeDiscoveryProvider` (required by `ARCHITECTURE.md` & `STANDARDS.md`).
- **Phase 1 MVP Candidate:**
  - **Best long-term quality/ID stability/cost:** **Overture Maps** monthly Indonesia/regional extract pre-ingested into an isolated read-only PostGIS schema/table (or queried via bounded worker), **filtering/inspecting per-feature source licensing** (or noting OSM ODbL obligations).
  - **Fastest low-volume POC:** **Overpass API** adapter (`way` + `relation`) behind `BuildingDiscoveryProvider` with strict user-triggered caps, `User-Agent`, rate limit, and caching — strictly non-production/low-volume until self-hosted Overpass or Overture extract is approved.
- **Hard Gate (`PW-05` / `PW-11`):** PO supplies an explicitly authorized test bounding box (or approved synthetic district) to verify actual residential footprint density, parcel separation accuracy, and satellite imagery alignment.

---

## 5. Security, Privacy & Architectural Feasibility

### 5.1 Security & Privacy Review (Indonesia UU PDP — Law No. 27 of 2022)
- Even without NIK/KK (`PRD` non-goal), **full name + residential address + linked house coordinates** constitute **General Personal Data** under Indonesia's **UU PDP (Law No. 27/2022)**.
- Moving from single-user private personal notes (Phase 1) to **shared (Phase 2)** and **closed community (Phase 3)** introduces clear data controller obligations:
  - Explicit, informed, purpose-limited consent and easy withdrawal.
  - Defined **retention schedule** and deletion/correction workflows (note UU PDP response window guidelines up to **3×24 hours / 72 hours** for data subject rights requests).
  - Privacy notice disclosing third-party **map tile requests** (user IP + viewed z/x/y bounding box sent to street/satellite tile providers).
  - Electronic System Provider (PSE) registration review before public multi-user SaaS operation.
- **Authentication & Session Feasibility (`D10`):**
  - Opaque server-side session token stored hashed (`SHA-256`) in `sessions` table, cookie flags: `HttpOnly`, `Secure` (in HTTPS prod), `SameSite=Lax`, optional `__Host-` prefix in prod.
  - **Missing detail:** CSRF protection mechanism must be concrete (e.g., synchronizer token endpoint `GET /api/v1/auth/csrf` + `X-CSRF-Token` header on all unsafe methods + strict `Origin`/`Sec-Fetch-Site` check).
  - Same-origin `/api/v1` reverse proxy in prod (Caddy/Nginx/Cloudflare); in local dev configure Next.js `rewrites` or local proxy so cookies remain same-origin.
- **Media Upload Security (`BR-12`):**
  - Validate magic bytes + actual decode via `sharp` (reject SVG/HTML/polyglots/corrupt files/decompression bombs), re-encode to WebP/JPEG stripping all EXIF/GPS/XMP metadata, enforce size/dimension caps, store under random UUID keys in a **private** bucket (no public ACL).
  - **Gap:** `DATA_MODEL.md` includes `scan_status` on `building_photos` — clarify whether `sharp` re-encoding satisfies Phase 1 MVP or if AV scanning (e.g., ClamAV) is required.
- **Tenant Isolation & Actor Privacy:**
  - Composite `(workspace_id, id)` FKs + service-layer guards + query-level scoping on every endpoint including lists, search, counts, media, and jobs.
  - Enforce PostgreSQL **Row-Level Security (RLS)**? Not currently proposed in `DATA_MODEL.md`; optional defense-in-depth decision if PO wants belt-and-suspenders isolation beyond app guards.
  - Author-only filtering for `house_notes` and `house_recognition` (`user_id = actorId`) MUST be tested explicitly with workspace `OWNER` trying to read another member's data (Phase 2+).

### 5.2 Architectural Feasibility Verdict
- **Modular monolith (Next.js + NestJS + PostgreSQL/PostGIS + DB job table):** **Feasible and well-scoped.** Eliminating Redis, Kubernetes, and microservices for Phase 1 keeps operational complexity minimal.
- **Durable DB-backed Discovery Worker (`D09`):** **Feasible.** Using PostgreSQL `SELECT ... FOR UPDATE SKIP LOCKED` with `lease_expires_at` and unique partial index on active jobs per area cleanly handles retries, crash recovery, and single-active-job-per-area concurrency without Redis.
- **PostGIS Spatial Performance:** GiST index on `buildings.geometry` + `areas.boundary`, bbox `&&` pre-filter followed by `ST_Intersects`, server-enforced viewport span & feature count cap. Note `BR-07` requires validating `ST_IsValid`, `ST_SRID = 4326`, coordinate bounds `[-180..180, -90..90]`, non-empty, and geometry type matching `mapping_method` (`Point` for `MANUAL_MARKER`, `Polygon`/`MultiPolygon` for `PROVIDER`/`MANUAL_POLYGON`).
- **PWA Offline Safety (`D12`):** Native Next.js `app/manifest.ts` + minimal static-shell service worker with explicit `Cache-Control: no-store` on `/api/*` and **no IndexedDB/CacheStorage persistence of personal data**.

---

## 6. Inconsistencies, Gaps & Missing Specifications Found

| ID | Docs Affected | Issue / Conflict | Suggested Resolution |
|---|---|---|---|
| **C1** | `PRD` (P09), `DATA_MODEL`, `API_CONTRACT` | PRD says "house photos", DB table is `building_photos (building_id)`, API is `/buildings/:id/photos`. | Clarify: allow photos on any `REGISTERED` building (with house optional) or restrict Phase 1 to `RESIDENTIAL` buildings with a house record. |
| **C2** | `BR-04`, `DATA_MODEL`, `API_CONTRACT` | `BR-04` requires *"flag partial overlap"* on discovery candidates, but neither `DATA_MODEL` nor `API_CONTRACT` viewport response defines an `isPartialOverlap` / `overlap_status` field. | Add `overlap_status` (`CONTAINED`/`PARTIAL`) or `is_partial_overlap boolean` on `buildings` (or `discovery` link) and expose in candidate viewport/detail response. |
| **C3** | `BR-08`, `DATA_MODEL`, `PW-01 plan` | Non-overlapping `house_holdings` intervals require PostgreSQL **`btree_gist`** extension for `EXCLUDE USING gist`, which isn't listed in `0001-enable-postgis.ts`. Also `end_on` inclusivity (same-day move out/in) is undefined. | Enable `btree_gist` in `PW-01` or `PW-07` migration; define `[start_on, end_on)` half-open interval (or document `next-day` rule for same-day moves). |
| **C4** | `BR-06`, `BR-10`, `PRD` (P10) | Manual `UNKNOWN` classification registers a building *without* a house; Insights counts only active registered houses. | Consistent by spec; explicitly show non-house/unclassified count separately or add clear copy in Insights UI to prevent user confusion. |
| **C5** | `BR-06`, `DATA_MODEL` | *"Block reclassification/archive when current households or dependent records require explicit resolution"* — ambiguous whether historical ended `house_holdings`, private `house_notes`, `house_recognition`, or `building_photos` count as blocking dependencies. | Define matrix: e.g. block on active `house_holdings`; require explicit confirm/preserve for archived history, photos, notes, recognition. |
| **C6** | `API_CONTRACT`, `BR-08`, `BR-17`, `DECISIONS` | Missing endpoints in `API_CONTRACT.md`: password reset/email verification, account deletion, workspace archive, `GET W/export` (`BR-17`), `POST W/households/:id/end-occupancy` (`BR-08`), `GET W/buildings/:id/photos`, `GET W/discovery-jobs` (list). | Add missing endpoint specs before their respective tasks (`PW-02`, `PW-05`, `PW-07`, `PW-09`, `PW-11`). |
| **C7** | `API_CONTRACT`, `BR-12`, `D10` | `GET /photos/:id` is ambiguous: binary stream (`image/*`, `private, no-store`) vs JSON envelope returning short-lived signed URL. Also CSRF endpoint/header contract (`GET /auth/csrf`, `X-CSRF-Token`) is unspecified. | Pick JSON signed-URL endpoint **or** separate binary proxy path (`/photos/:id/content`) and document CSRF handshake before `PW-02` / `PW-09`. |
| **C8** | `API_CONTRACT` | Anti-enumeration `404` rule should explicitly cover foreign IDs passed inside **query strings and request bodies** (`areaId`, `targetHouseId`, etc.), not just URL path params. | Confirm `404` for any foreign/inaccessible referenced ID in `PW-02` contract tests. |
| **C9** | `BR-06`, `BR-11`, `DATA_MODEL`, `API_CONTRACT` | `DELETE` semantics vary: `family_members` & `building_photos` have `archived_at`, while `house_notes` & `house_recognition` do not (hard delete vs soft delete). Also photo object-store GC policy undefined. | Hard delete `house_notes`/`house_recognition` on user request (`BR-11`); soft-archive `family_members` (`BR-06`); define physical S3 deletion job/grace period for deleted photos. |
| **C10** | `BR-03`, `DATA_MODEL` | `BR-03` allows overlapping areas with explicit assignment, but `buildings.area_id` is a single column (and nullability isn't stated). | Confirm Phase 1 uses single primary `area_id` (nullable for manual pins outside defined areas) or introduce `building_areas` join table. |
| **C11** | `API_CONTRACT`, `ARCHITECTURE`, `STANDARDS` | Concrete operational caps missing: max area km², max polygon vertices, max discovery duration/retries/pages, max viewport bbox & feature count, max photo size/px/count, rate limits, session TTL, password policy, Argon2id params, backup RPO/RTO. | Approve proposed baseline defaults in Section 7 (`OD-09`). |
| **C12** | `DATA_MODEL` | Every referenced parent table must define `UNIQUE (workspace_id, id)` for composite tenant-aware FKs to succeed in PostgreSQL. | Include explicit `UNIQUE (workspace_id, id)` constraint in migrations from `PW-02` onward. |
| **C13** | `README.md` / repo | `README.md` references `.github/` PR template, which does not exist; `.git/` is not initialized. | Initialize Git repo + add `.github/pull_request_template.md` as part of `PW-01` (after PO approval). |
| **C14** | `ARCHITECTURE`, `STANDARDS` | `DATA_MODEL` mentions `building_photos.scan_status` without specifying AV scanner; local dev MinIO image is deprecated/archived. | Use `sharp` decode/re-encode + confirm whether ClamAV is deferred past MVP; replace MinIO with Garage/SeaweedFS or R2/S3. |

---

## 7. Open Decisions Requiring Product Owner Approval

> **Update (2026-12-27):** All `OD-01`–`OD-12` resolved by Product Owner via Q&A and recorded in `docs/DECISIONS.md` (`D15`–`D26`). `PW-00` closed as `done`; `PW-01` authorized.

| ID | Decision Topic | Approved Outcome (2026-12-27) | Ref | Tasks |
|---|---|---|---|---|
| **OD-01** | **Node.js & Stack Pins** | Node.js 26 Active LTS (`v26.13.1` local) + all §3.2 pins (`typescript@6.0.3`, `next@16.5.3`, `react@19.3.1`, `@nestjs/*@12.7.6`, `typeorm@1.1.4`, `@nestjs/typeorm@12.0.4`, `pnpm@12.31.0`, `@types/node@26.6.12`) | `D15` | `PW-01` |
| **OD-02** | **Local Dev PostGIS & Tooling** | Native macOS Homebrew `postgresql@17` + `postgis` locally; CI keeps `postgis/postgis:17-3.7` | `D16` | `PW-01` |
| **OD-03** | **Validation, Module Format & Test Runner** | `class-validator` + `class-transformer` (API DTOs), **CommonJS (CJS)** API module format, **Vitest** (unit/integration) + **Playwright** (E2E UI) | `D17` | `PW-01` |
| **OD-04** | **Git Repo Init & Branching** | Local `git init`, `main` + feature branch per task, add `.github/pull_request_template.md` | `D18` | `PW-01` |
| **OD-05** | **Street & Satellite Map Providers** | Dev: OpenFreeMap (street) + optional Esri World Imagery (if API key provided); prod gate `PW-11`: Protomaps self-host or MapTiler Flex | `D19` | `PW-04`, `PW-11` |
| **OD-06** | **Building Footprint Provider** | CI: `FakeDiscoveryProvider`; dev/prod target: Overture Maps monthly regional extract + per-feature attribution check | `D20` | `PW-05`, `PW-11` |
| **OD-07** | **Object Storage (replacing MinIO)** | Local: Garage; prod: private AWS S3 (`ap-southeast-3` Jakarta) or Cloudflare R2 | `D21` | `PW-09`, `PW-11` |
| **OD-08** | **Auth Recovery / Email & Hosting** | Phase 1 local/private without email verification; select hosting/domain/email provider before `PW-11` | `D22` | `PW-02`, `PW-11` |
| **OD-09** | **Operational Caps & Security Defaults** | `4 km²` area (warn >`1 km²`), `500` vertices, `0.02°`/`500` bbox, `10` pages/`500` candidates/`3` retries/`30s` timeout/`5m` lease, `10 MB`/`2048px`/`10` photos WebP, `14d` sliding / `30d` abs session, `10+` char password + Argon2id, page `25`/max `100` | `D23` | `PW-02`–`PW-10` |
| **OD-10** | **Schema/API Clarifications (`C1`–`C10`)** | All §6 recommendations accepted (`building_photos` on registered buildings, `overlap_status`, `btree_gist` + `[start_on, end_on)`, reclassification matrix, missing endpoints, signed-URL/proxy + `X-CSRF-Token`, foreign-ID `404`, hard-delete vs archive, single nullable `area_id`) | `D24` | `PW-02`–`PW-09` |
| **OD-11** | **Privacy, Legal (UU PDP/ODbL) & RPO/RTO** | Mandatory gate before real data enters staging/prod (`PW-11`); deletion SLA `≤ 72h`; daily encrypted backup, `RPO ≤ 24h`, `RTO ≤ 4h`, quarterly drill | `D25` | `PW-11` |
| **OD-12** | **Browser & Device Support Matrix** | Latest 2 versions Chrome/Safari/Firefox/Edge, 360px mobile baseline, non-map list fallback if WebGL unavailable | `D26` | `PW-04`, `PW-10` |

---

## 8. Key Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| **ODbL Share-Alike legal ambiguity** (OSM footprints + user edits + private PII) | Medium | High | Keep raw `building_sources` snapshot separated; obtain legal sign-off before Phase 2/3 sharing; evaluate Google CC-BY / Microsoft CDLA / Overture source filtering |
| **Node 22 EOL (2027-04-30)** if D15 kept as-is | High | Medium | Adopt Node 24 LTS (or 26 LTS) in `OD-01` before `PW-01` |
| **TS 7 peer mismatch** breaking ESLint/Next builds | High | Medium | Pin `typescript@6.0.3`; guard via frozen lockfile & CI |
| **PostGIS `linux/amd64` only on Apple Silicon** | High | Medium | Explicitly test chosen local DB setup in `PW-01` Task 2 |
| **Unmaintained `minio/minio` image** introducing CVEs | High | High | Ban MinIO; adopt Garage/SeaweedFS/R2/S3 (`OD-07`) |
| **Patchy OSM building coverage** in Indonesian RT/kampung | High | High | Prioritize Overture Maps (conflated Google+MS+OSM) and preserve seamless manual polygon/marker fallback (`D02`) |
| **Third-party tile requests leaking viewed area** | Medium | Medium | Disclose in privacy notice; avoid sending PII/house IDs to tile hosts; consider self-hosted Protomaps PMTiles for prod |
| **NestJS 12 + TypeORM 1.1 ESM/decorator friction** | Medium | Medium | Verify full NestJS DI + TypeORM migration + test runner cycle in `PW-01` Task 1 before domain coding |
| **Accidental offline caching of resident PII** in PWA | Low | High | Static-shell-only allowlist in SW; `Cache-Control: no-store` on `/api/*`; automated Playwright/header test in `PW-10` |
| **Real data exposure under UU PDP** | Medium | Critical | Enforce synthetic-only fixtures in repo/CI/screenshots; complete privacy/retention/consent gate before prod (`PW-11`) |

---

## 9. Implementation Dependency Graph

```mermaid
flowchart TD
    PW00["PW-00: Assessment (in_review)"] -->|PO Approval Gate| PW01["PW-01: Monorepo, PostGIS, Health, CI"]
    PW01 --> PW02["PW-02: Auth, Session, CSRF, Private Workspace"]
    PW02 --> PW03["PW-03: Area Hierarchy & Boundaries"]
    PW03 --> PW04["PW-04: Map UI, Provider Adapter, Manual Geometry"]
    PW04 --> PW05["PW-05: Discovery Jobs & Candidates"]
    PW05 --> PW06["PW-06: Classification & House Lifecycle"]
    PW06 --> PW07["PW-07: Households, Occupancy History & Family"]
    PW07 --> PW08["PW-08: Private Notes & Recognition"]
    PW08 --> PW09["PW-09: Private House Photos & Search"]
    PW09 --> PW10["PW-10: Insights, PWA & Mobile Polish"]
    PW10 --> PW11["PW-11: Phase 1 Release Gate"]
    PW11 -->|Gate| PW12["PW-12: Shared Workspace & Invites (Phase 2)"]
    PW12 --> PW13["PW-13: Field/Record Policy & Audit"]
    PW13 --> PW14["PW-14: Phase 2 Release Gate"]
    PW14 -->|Gate| PW15["PW-15: Closed Community (Phase 3)"]
    PW15 --> PW16["PW-16: Contributions & Moderation"]
    PW16 --> PW17["PW-17: Phase 3 Release Gate"]
```

---

## 10. Verification Log (Commands Run in PW-00)

| Check | Command / Source | Result |
|---|---|---|
| Repo & Git status | `git status; git branch -a; git log -n 10 --oneline` | Not a Git repository (`fatal: not a git repository`) |
| Hidden files check | `ls -la && ls -la .github` | `.github/` missing (discrepancy with `README.md`) |
| Local toolchain | `node/npm/pnpm/yarn/corepack/docker/psql/python3/git/gh --version` | `node v20.19.6`, `npm 11.9.0`, `corepack 0.34.1`, `yarn 1.22.22`, `git 2.50.1`, `python3 3.9.6`; `pnpm/docker/psql/gh` missing; `nvm` has `v22.16.0`, `v24.13.0`, `v26.13.1` |
| System arch | `uname -a` | Darwin 25.6.0 `arm64` (Apple Silicon) |
| npm versions & peerDeps | `npm view <pkg> version / engines / peerDependencies` | Verified exact versions in Section 3.2; caught `typescript@7.1.2` vs ESLint `<6.1.0` peer conflict |
| PostGIS Docker Hub tags & arch | Docker Hub v2 API for `postgis/postgis` | Verified `17-3.7`, `17-3.7-alpine`, `18-3.7` exist and are **`linux/amd64` only** |
| Homebrew DB formulae | `brew info postgresql@17 postgis` | Bottled: `postgresql@17` `17.12`, `postgis` `3.7.1` (not installed) |
| Overture STAC POC | `curl https://stac.overturemaps.org/catalog.json` | HTTP 200; `latest: 2026-12-16.0` |
| Overpass API synthetic POC | `curl https://overpass-api.de/api/interpreter` (Monas public bbox) | HTTP 200; 5 building ways, timestamp `2026-12-27T01:57:41Z`, stable `way/<id>` |
| OpenFreeMap style POC | `curl -I https://tiles.openfreemap.org/styles/liberty` | `HTTP/2 200`, Cloudflare CDN, public CORS `*`, 24h cache-control |
| App tests / lint / build | N/A | **Not executed — no application exists yet (`PW-00` assessment only)** |

### Unverified / Out of Scope for PW-00
- Actual building footprint completeness & satellite imagery age/resolution over RT 013 (awaiting PO-authorized bounding box).
- DuckDB GeoParquet S3 read benchmark for Overture Maps (pending `OD-06`).
- Runtime verification of `NestJS 12` + `TypeORM 1.1` + `TypeScript 6.0` + `argon2` + `sharp` + `pnpm` install (scheduled in `PW-01`/`PW-09`).
- Legal sign-off on OSM ODbL Share-Alike, UU PDP (Law 27/2022), and provider ToS (Product Owner / legal review).

---

## 11. Next Gate

**STOP.** `PW-00` is submitted as `in_review`. No `PW-01` scaffolding or application code will begin until the Product Owner:
1. Reviews this document (`docs/ASSESSMENT.md`).
2. Approves or amends `OD-01` through `OD-12` (minimum `OD-01`–`OD-04`, `OD-09`, `OD-10` to unblock `PW-01`).
3. Records approvals (approver, date, rationale) in `docs/DECISIONS.md` and authorizes starting `PW-01`.
