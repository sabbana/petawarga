# PW-10 Implementation Plan — Insights + PWA + Mobile Polish

**Task:** `PW-10` (Phase 1)
**Depends on:** `PW-09` (reviewed & approved `done`)
**Linked Requirements:** `P10`, `P11`, `BR-02`, `BR-10`, `BR-11`, `BR-16`, `D26`

> **Scope discipline:** Installable PWA shell (manifest, icons, minimal service worker that caches **only static shell assets** — **never** API responses, personal notes, photos, household records, or CSRF/session cookies!), clear offline warning banner, compact insights dashboard page (`/workspaces/[workspaceId]/insights`) excluding candidates & archived houses, and mobile/keyboard accessibility polish across core flows (`min-h-[44px]` touch targets, focus rings, Indonesian labels).

---

## 1. Interfaces & Deliverables

### 1.1 Insights Endpoint (optional area rollup extension)
- Extend or add `GET /workspaces/:workspaceId/insights/summary?areaId=`:
  - Active `registeredHouses` (excludes `CANDIDATE`, `IGNORED`, and archived).
  - `candidateCount` (reported separately, excluded from denominator).
  - `occupiedHouses`, `vacantHouses`, `unknownOccupancyHouses`.
  - `totalActiveHouseholds`.
  - Actor-scoped `knownCount`, `partialCount`, `unknownRecognitionCount`, `knownPercent` (`0` when `registeredHouses === 0`).

### 1.2 Installable PWA Shell & Offline Guard
- `apps/web/src/app/manifest.ts` — app name, short_name (`PetaWarga`), `display: 'standalone'`, theme color, synthetic SVG/PNG icons.
- `apps/web/public/sw.js` — caches only static shell icons/manifest; explicitly bypasses `/api/` and never caches authenticated pages, JSON payloads, or photos (`Cache-Control: private, no-store`).
- Client-side `OfflineBanner` (`navigator.onLine` + `online`/`offline` events) warning users that mutations require connectivity and no personal data is cached offline.

### 1.3 Insights Page & Mobile Polish
- `/workspaces/[workspaceId]/insights` — summary cards (houses, recognition %, occupancy breakdown, active households, separate candidate count), area filter, and direct links back to Map / Areas.
- Link from `/workspaces` and `/workspaces/[workspaceId]/map` to `/insights`.
- Keyboard/touch accessibility review: `focus-visible` outlines, accessible labels, responsive cards on 360px mobile width.

### 1.4 Acceptance Tests
- Insights counts strictly exclude `CANDIDATE`, `IGNORED`, and archived houses/buildings.
- Empty workspace returns `0%` (never `NaN`/`null`).
- Service worker test/inspection confirms `/api/*`, photos, and personal data are never cached.
- Cross-tenant `404` on `/insights/summary`.
- Offline banner renders when offline and clears on reconnect.
