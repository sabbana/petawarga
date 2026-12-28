# PetaWarga — Phase 3 Release Gate (`PW-17`)

Date: 2026-12-28
Scope: `PW-15` (Closed community approval & metadata-only discovery), `PW-16` (Versioned contribution proposals & moderation), `PW-17` (Phase 3 Release Gate).
Status: **Code/Tests Verified (`blocked` for public/real-data production pending external PO/legal gates)**

## 1. Automated Verification Matrix (`BR-02`, `BR-11`, `BR-13`, `BR-14`, `BR-15`, `BR-16`, `D33`)

| Control | Evidence | Status |
|---|---|---|
| Migrations `0015-community-discovery` & `0016-contributions` idempotent (×2) | `pnpm db:migrate` (run 1 applied 2, run 2 `No migrations are pending`) | PASS |
| `COMMUNITY` mode starts with `discoverable = false` (no auto-publish) | `apps/api/test/phase3-community-contributions.e2e-spec.ts` | PASS |
| Cannot enable `discoverable` while `PRIVATE` (`422`) | `phase3-community-contributions.e2e-spec.ts` | PASS |
| Discovery returns strictly coarse metadata (`name`, `regionLabel`, `memberCount`) — zero coordinates/buildings/member names | `phase3-community-contributions.e2e-spec.ts` | PASS |
| Closed join approval defaults to least-privilege `VIEWER`; duplicate request & double-approve return `409` | `phase3-community-contributions.e2e-spec.ts` | PASS |
| Default-deny sharing policy still protects ungranted buildings & blocks hidden building proposals (`404`) | `phase3-community-contributions.e2e-spec.ts` | PASS |
| Proposal patch allowlist strips `contactLabel` & rejects `notes`/`isHome`/`recognition` (`422`) | `contributions.spec.ts`, `phase3-community-contributions.e2e-spec.ts` | PASS |
| Atomic proposal approval bumps `buildings.version`; double-approve `409`; stale `baseVersion` commits `STALE` & returns `409` | `phase3-community-contributions.e2e-spec.ts` | PASS |
| Downgrade `COMMUNITY -> PRIVATE` revokes non-owners, cancels pending join requests, resets `discoverable = false` | `phase3-community-contributions.e2e-spec.ts` | PASS |
| Full monorepo suite (`lint`, `typecheck`, unit, integration, **17/17 E2E files / 35/35 tests**) | Task `task-3321` | PASS |
| Fixed NestJS `LegacyRouteConverter` warning (`forRoutes('{*path}')`) | Clean startup log | PASS |

## 2. Open External Gates (Mandatory Before Real Resident / Public Rollout)
- **Cloudflare R2 (`S3_*`)**: Currently `PHOTO_STORAGE_BACKEND=local` (`/tmp`, ephemeral on Vercel).
- **Resend (`RESEND_API_KEY`, `MAIL_FROM`)**: Currently `MAIL_PROVIDER=noop`.
- **Distributed Rate Limiter**: Replace in-memory limiter before multi-instance/public traffic.
- **Formal UU PDP (Law 27/2022) & OSM ODbL Legal Review (`D30`/`D33`)**.
- **Neon Scheduled Backup & Restore Drill** + **RT 013 Real Coverage / Protomaps PMTiles (`D19`/`D20`)**.
- **Operational moderation policy & retention SLA** approved by Product Owner.

## 3. Sign-Off
- Engineering & automated tests: **Complete (synthetic fixtures only)**.
- Formal production/legal/moderation approval: **OPEN (Product Owner)** — do NOT deploy real resident data or push without explicit PO approval.
