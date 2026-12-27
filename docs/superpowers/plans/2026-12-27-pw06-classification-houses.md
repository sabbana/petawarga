# PW-06 Implementation Plan — Classification & Registered House Lifecycle

**Task:** `PW-06` (Phase 1)
**Depends on:** `PW-05` (reviewed & approved `done`)
**Linked Requirements:** `P05`, `BR-06`, `BR-07`, `BR-10`, `BR-16`, `D03`, `D10`, `D24`

> **Scope discipline:** Atomic candidate/building classification into residential (`houses` created in same transaction) or non-residential (no house), `ignore` / `restore` / `archive` state machine with dependency checks, and house detail/update endpoints. No household/family records yet (`PW-07` — reserve hook/table seam only if needed).

---

## 1. Interfaces & Schema

### 1.1 Database Migration (`0006-houses.ts`, timestamp `> 1735261200005`)
- `houses`:
  - `id uuid PRIMARY KEY`
  - `workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
  - `building_id uuid NOT NULL` (composite FK `(workspace_id, building_id) REFERENCES buildings(workspace_id, id)`)
  - `label text NULL`, `house_number text NULL`, `address text NULL`
  - `occupancy_status text NOT NULL DEFAULT 'UNKNOWN' CHECK (occupancy_status IN ('UNKNOWN','OCCUPIED','VACANT'))`
  - `version integer NOT NULL DEFAULT 1 CHECK (version >= 1)`
  - `archived_at timestamptz NULL`
  - `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`
  - `UNIQUE (workspace_id, id)`
  - Partial unique index: `UNIQUE (workspace_id, building_id) WHERE archived_at IS NULL`

### 1.2 Endpoints
- `POST /workspaces/:workspaceId/buildings/:id/classify` (`If-Match`): `{ classification, label? }` -> atomically sets `state = 'REGISTERED'`, creates exactly one active `houses` row when `classification === 'RESIDENTIAL'` (no house for `UNKNOWN`/non-residential!). Blocks reclassifying `RESIDENTIAL` -> non-residential if active house dependencies exist (check hook ready for `PW-07` `house_holdings`).
- `POST /workspaces/:workspaceId/buildings/:id/ignore` (`If-Match`): only `CANDIDATE` with no dependent house (`409` otherwise).
- `POST /workspaces/:workspaceId/buildings/:id/restore` (`If-Match`): restores `IGNORED` -> `CANDIDATE` (or unarchives if appropriate).
- `POST /workspaces/:workspaceId/buildings/:id/archive` (`If-Match`): soft-archives building + linked house (never hard delete per `BR-06`).
- `GET /workspaces/:workspaceId/houses` (paginated `q`, `areaId`, `occupancy`) + `GET/PATCH /workspaces/:workspaceId/houses/:id` (`If-Match` `409`).
- Extend `GET /buildings` viewport feature with optional `houseId` when registered residential (`API_CONTRACT.md`).

### 1.3 Acceptance Tests
- Candidate classified `UNKNOWN` or `COMMERCIAL` registers building with **no** `houses` row.
- Candidate classified `RESIDENTIAL` atomically creates exactly **1** `houses` row in same transaction (and re-classifying `RESIDENTIAL` is idempotent / never creates duplicate house).
- `ignore` allowed only on `CANDIDATE`; rediscovery preserves `IGNORED`; `restore` restores `IGNORED` -> `CANDIDATE`.
- Upgrading marker -> polygon preserves both `buildingId` and linked `houseId`.
- `archive` excludes building & house from normal queries without hard delete.
- Foreign IDs return `404`; stale `If-Match` returns `409`.
