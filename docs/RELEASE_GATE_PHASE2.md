# PetaWarga — Phase 2 Release Gate (`PW-14`)

Date: 2026-12-28
Scope: `PW-12` (Shared workspace & invitation lifecycle), `PW-13` (Field + per-record policy & audit), `D34` (Non-residential public share links), `D35` (Vercel + Neon + R2 + Resend + CI/CD).
Status: **Code/Tests Verified (`in_review`) — External Infra & Legal Gates Remain OPEN**

## 1. Automated Verification Matrix (`BR-01`, `BR-02`, `BR-11`, `BR-13`, `BR-14`, `BR-16`, `BR-17`)

| Control | Test Suite | Status |
|---|---|---|
| Single-use hashed SHA-256 invitations, expiry, replay rejected | `apps/api/test/invitations.e2e-spec.ts` | PASS |
| Immediate revoke at API & media access | `apps/api/test/invitations.e2e-spec.ts` | PASS |
| `OWNER`/`ADMIN`/`EDITOR`/`VIEWER` RBAC matrix (`VIEWER` 403 on mutations) | `apps/api/test/invitations.e2e-spec.ts` | PASS |
| Atomic `SHARED -> PRIVATE` downgrade revokes non-owners & pending invites; no auto-restore | `apps/api/test/invitations.e2e-spec.ts` | PASS |
| Default-deny `workspace_sharing_policies` & per-record `sharing_grants` conjunction | `apps/api/test/sharing-policy.e2e-spec.ts` | PASS |
| Zero count oracle leak on `insights` & `search` for non-owners | `apps/api/test/sharing-policy.e2e-spec.ts` | PASS |
| Private notes, recognition, and `isHome` strictly author-only (even from `OWNER`) | `apps/api/test/recognition-notes.integration.spec.ts`, `photos-search.integration.spec.ts` | PASS |
| Optimistic concurrency `If-Match` `409` on policy/building/workspace mutations | `auth-workspace`, `sharing-policy`, `buildings` E2E | PASS |
| Zero PII / tokens / consent payloads in `audit_events` | `apps/api/test/sharing-policy.e2e-spec.ts` | PASS |
| Narrow `D34` non-residential public share (zero PII, `noindex`, revoke -> instant `404`) | `apps/api/test/public-share.e2e-spec.ts` | PASS |
| Non-PII GeoJSON marker export/import & cross-workspace copy | `apps/api/test/marker-transfer.e2e-spec.ts` | PASS |
| Production CI/CD (GitHub Actions `52293607581` / `52293607582`, Neon + Vercel) | Live smoke verified | PASS |

## 2. Open External Gates (Must Be Closed by Product Owner Before Real Resident Data)
- **Cloudflare R2 (`S3_*`)**: Currently `PHOTO_STORAGE_BACKEND=local` (`/tmp`, ephemeral on Vercel).
- **Resend (`RESEND_API_KEY`, `MAIL_FROM`)**: Currently `MAIL_PROVIDER=noop` (reset/verify/invite emails not delivered).
- **Distributed Rate Limiter**: Currently in-memory per serverless instance.
- **Neon Scheduled Backups & Restore Drill**: Local `pg_dump`/`pg_restore` drill passed; production scheduled backup policy still pending.
- **Formal UU PDP (Law 27/2022) & OSM ODbL Legal Review (`D30`/`D33`)**: Mandatory before real resident or public multi-user rollout.
- **RT 013 Real Coverage & Self-Hosted Protomaps PMTiles (`D19`/`D20`)**: Pending production map data verification.

## 3. Sign-Off
- Engineering verification: **Complete (synthetic fixtures only)**.
- Formal production/legal approval: **OPEN (Product Owner)**.
