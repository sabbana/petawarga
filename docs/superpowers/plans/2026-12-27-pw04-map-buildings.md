# PW-04 Implementation Plan — Map UI, Provider Adapter/Attribution, Viewport & Manual Geometry

**Task:** `PW-04` (Phase 1)
**Depends on:** `PW-03` (reviewed & approved `done`)
**Linked Requirements:** `P04`, `BR-02`, `BR-03`, `BR-07`, `BR-16`, `D02`, `D11`, `D19`, `D23`, `D24`, `D26`

> **Scope discipline:** Hybrid manual mapping (`MANUAL_POLYGON`, `MANUAL_MARKER`), MapLibre GL JS + Terra Draw map shell, OpenFreeMap street tiles (+ optional Esri World Imagery satellite if API key env configured), provider attribution, bounded viewport query with stale-request abort, and keyboard-accessible non-map list alternative. No discovery jobs yet (`PW-05`), no house/household records yet (`PW-06`/`PW-07`).

---

## 1. Interfaces & Schema

### 1.1 Database Migration (`0004-buildings.ts`, timestamp `> 1735261200003`)
- `buildings`:
  - `id uuid PRIMARY KEY`
  - `workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
  - `area_id uuid NULL` (composite FK `(workspace_id, area_id) REFERENCES areas(workspace_id, id)` — single nullable primary area per `D24`/`C10`)
  - `state text NOT NULL CHECK (state IN ('CANDIDATE','REGISTERED','IGNORED'))`
  - `classification text NOT NULL CHECK (classification IN ('UNKNOWN','RESIDENTIAL','COMMERCIAL','RELIGIOUS','PUBLIC_FACILITY','EDUCATION','STORAGE','OTHER'))`
  - `mapping_method text NOT NULL CHECK (mapping_method IN ('PROVIDER','MANUAL_POLYGON','MANUAL_MARKER'))`
  - `geometry geometry(Geometry, 4326) NOT NULL`
  - `label text NULL`
  - `overlap_status text NULL CHECK (overlap_status IN ('CONTAINED','PARTIAL'))` (seam for `PW-05` per `D24`/`C2`)
  - `version integer NOT NULL DEFAULT 1 CHECK (version >= 1)`
  - `archived_at timestamptz NULL`
  - `created_at timestamptz NOT NULL DEFAULT now()`
  - `updated_at timestamptz NOT NULL DEFAULT now()`
  - `UNIQUE (workspace_id, id)`
  - `CHECK (ST_SRID(geometry)=4326 AND ST_IsValid(geometry) AND NOT ST_IsEmpty(geometry))`
  - `CHECK ((mapping_method = 'MANUAL_MARKER' AND GeometryType(geometry) = 'POINT') OR (mapping_method IN ('PROVIDER','MANUAL_POLYGON') AND GeometryType(geometry) IN ('POLYGON','MULTIPOLYGON')))`
  - `CREATE INDEX idx_buildings_geom_gist ON buildings USING GIST (geometry)`

### 1.2 Endpoints (`/api/v1/workspaces/:workspaceId/buildings`)
- `GET /buildings?bbox=minLon,minLat,maxLon,maxLat&areaId=&state=&classification=` — enforces viewport cap (`0.02° × 0.02°`, max `500` buildings, returns `{ items, truncated }`), minimal viewport fields `{ buildingId, geometry, state, classification, mappingMethod, version }` (no PII).
- `POST /buildings` — manual `{ areaId?, classification, mappingMethod, geometry, label? }`; rejects wrong geometry type for method (`422`), foreign `areaId` (`404`); starts `REGISTERED`.
- `GET /buildings/:id` — full authorized building detail + `ETag`.
- `PATCH /buildings/:id` — `If-Match` (`409` stale); updates `geometry`/`mappingMethod` (same `id` preserved on marker -> polygon upgrade per `BR-07`!), `label`, `areaId`.

### 1.3 Web Map UI (`/workspaces/[workspaceId]/map`)
- Install `maplibre-gl@6.23.1`, `terra-draw@1.42.1`, `terra-draw-maplibre-gl-adapter@1.5.0` (dynamic import `ssr: false`).
- Street style: **OpenFreeMap** (`https://tiles.openfreemap.org/styles/liberty`) with visible attribution.
- Satellite toggle: **Esri World Imagery** only if `NEXT_PUBLIC_ESRI_API_KEY` configured (graceful street-only fallback otherwise, `"Powered by Esri"` attribution visible when active).
- Debounced viewport fetch + `AbortController` cancelling stale requests.
- Accessible list alternative when WebGL unavailable (`D26`) or for keyboard-only users.

---

## 2. Acceptance Tests
- Viewport bbox cap (`>0.02°`) rejected (`422`), `>500` features sets `truncated: true`.
- Marker rejects Polygon and Polygon rejects Point (`422`).
- Marker -> Polygon upgrade preserves exact same `buildingId` and increments `version`.
- Foreign `areaId` / foreign `buildingId` returns `404`.
- Invalid `If-Match` returns `409`.
- Frontend map shell builds cleanly with `ssr: false` dynamic import and non-map fallback.
