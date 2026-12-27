# PW-11 Implementation Plan — Phase 1 Release Gate

**Task:** `PW-11` (Phase 1 Final Gate)
**Depends on:** `PW-10` (reviewed & approved `done`)
**Linked Requirements:** `P01`–`P11`, `BR-01`–`BR-17`, `D11`, `D19`–`D26`

> **Release rule (`AGENTS.md`):** No production deployment without explicit Product Owner approval and verified evidence for every gate below. Keep Phase 2/3 features gated out.

---

## 1. Release Gate Checklist

### 1.1 Automated & Security Verification
- Run full CI parity locally (and on remote GitHub Actions once remote is attached):
  - `pnpm install --frozen-lockfile`, `pnpm peers check`, `pnpm audit --audit-level=high`
  - `pnpm lint`, `pnpm typecheck`, `pnpm db:migrate` (×2), `pnpm test`, `pnpm test:integration`, `pnpm test:e2e`, `env -u NODE_ENV pnpm build`
- Add Playwright interactive browser E2E against running web + API covering `P01`–`P11` (synthetic fixtures only, 360px mobile viewport + keyboard navigation).
- Security review: CSRF/Origin, `__Host-pw_session` + `Secure` over HTTPS staging, `Cache-Control: private, no-store` on photos/personal routes, `X-Content-Type-Options: nosniff`, actor-only notes/recognition (even for OWNER), zero PII in logs, `sw.js` static-only allowlist.

### 1.2 External Provider & Legal Gates (Product Owner Required)
- Authorized RT 013 bounding box & **Overture Maps** real extract coverage test (replace/gate `FakeDiscoveryProvider` behind config while keeping `FakeDiscoveryProvider` in CI).
- Valid **Esri ArcGIS Location Platform** API key (`Basemap styles` privilege) & satellite imagery capture-date check (`Wayback`).
- Final production street tile host decision (**Protomaps PMTiles self-host** vs **MapTiler Flex** per `D19`).
- Production **object storage** adapter behind `ObjectStorageProvider` (**Garage / S3 / R2** — never MinIO per `D21`).
- Production hosting, domain, TLS, email provider decision, and remote GitHub repository / CI run.
- Legal sign-off: **UU PDP (Law 27/2022)** privacy notice (incl. third-party tile request disclosure), retention/deletion policy, and **OSM ODbL** share-alike review.

### 1.3 Operational Readiness
- Backup & restore drill (`pg_dump` / `pg_restore` + private photo storage restore) targeting **RPO ≤ 24h / RTO ≤ 4h** (`D25`).
- Staging HTTPS smoke test verifying `__Host-pw_session` `Secure` cookie, PWA installability, offline banner, and zero console errors.
- Record all sign-offs and evidence in `harness/STATUS.md` and `harness/tasks.json` before requesting Phase 1 Go-Live approval.
