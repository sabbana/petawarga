# PW-05 Implementation Plan — Building Discovery Jobs & Candidate Preview

**Task:** `PW-05` (Phase 1)
**Depends on:** `PW-04` (reviewed & approved `done`)
**Linked Requirements:** `P03`, `BR-02`, `BR-04`, `BR-05`, `BR-06`, `BR-07`, `BR-16`, `D03`, `D09`, `D20`, `D23`, `D24`

> **Scope discipline:** Explicit user-triggered bounded discovery jobs backed by PostgreSQL (`SELECT ... FOR UPDATE SKIP LOCKED` + lease + cursor), deterministic `FakeDiscoveryProvider` for tests/CI, `building_sources` snapshot deduplication (`UNIQUE (workspace_id, provider, external_id)`), and `overlap_status` (`CONTAINED`/`PARTIAL`). Never overwrite manual edits, classification, or `IGNORED` state on rediscovery. No Redis, no background scraping, no house creation yet (`PW-06`).

---

## 1. Interfaces & Schema

### 1.1 Database Migration (`0005-discovery.ts`, timestamp `> 1735261200004`)
- `building_sources`:
  - `id uuid PRIMARY KEY`, `workspace_id uuid NOT NULL`, `building_id uuid NOT NULL`
  - Composite FK `(workspace_id, building_id) REFERENCES buildings(workspace_id, id)`
  - `provider text NOT NULL`, `external_id text NOT NULL`
  - `source_geometry geometry(MultiPolygon, 4326) NOT NULL`
  - `source_revision text NULL`, `last_seen_at timestamptz NOT NULL DEFAULT now()`
  - `UNIQUE (workspace_id, provider, external_id)` (`BR-05`)
- `discovery_jobs`:
  - `id uuid PRIMARY KEY`, `workspace_id uuid NOT NULL`, `area_id uuid NOT NULL`, `requested_by uuid NOT NULL`
  - Composite FK `(workspace_id, area_id) REFERENCES areas(workspace_id, id)`
  - `status text NOT NULL CHECK (status IN ('PENDING','RUNNING','SUCCEEDED','FAILED','CANCELLED'))`
  - `provider text NOT NULL`, `boundary_snapshot geometry(MultiPolygon, 4326) NOT NULL`
  - `cursor text NULL`, `attempts integer NOT NULL DEFAULT 0`, `processed_count integer NOT NULL DEFAULT 0`
  - `error_code text NULL`, `lease_expires_at timestamptz NULL`
  - `idempotency_key uuid NOT NULL`, `UNIQUE (workspace_id, idempotency_key)`
  - Partial unique index: one active job (`status IN ('PENDING','RUNNING')`) per `(workspace_id, area_id)` (`BR-04`, `D09`)

### 1.2 Provider Port & Endpoints
- `BuildingDiscoveryProvider`: `discover(boundary: AreaBoundary, cursor?: string): Promise<DiscoveryPage>`
- `FakeDiscoveryProvider` (deterministic paginated synthetic footprints, including partial-overlap boundary footprints and simulated transient failure).
- `POST /workspaces/:workspaceId/areas/:id/discovery-jobs` (requires `Idempotency-Key` UUID header; returns `202 { jobId, status }`; requires valid area boundary).
- `GET /workspaces/:workspaceId/discovery-jobs` (list jobs in workspace — per `D24`/`C6`).
- `GET /workspaces/:workspaceId/discovery-jobs/:id` (sanitized status/counts, never raw provider errors).
- `POST /workspaces/:workspaceId/discovery-jobs/:id/retry` (only `FAILED`, bounded max `3` retries per `D23`).

### 1.3 Acceptance Tests
- Concurrent start on same area rejected (`409`); same `Idempotency-Key` returns existing job idempotently.
- Repeat/retry discovery never duplicates `building_sources` or `buildings` (`UNIQUE (workspace_id, provider, external_id)`).
- Rediscovery updates `building_sources.source_geometry` / `last_seen_at` **without** overwriting user-edited `buildings.geometry`, `classification`, `label`, or `IGNORED` state.
- Partial overlap flagged `overlap_status = 'PARTIAL'`, contained flagged `'CONTAINED'`.
- Exceeding `10` pages / `500` candidates caps cleanly (`D23`).
- Foreign `areaId` / `jobId` returns `404`.
