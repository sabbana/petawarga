# PW-09 Implementation Plan — Secure House Photos & Search

**Task:** `PW-09` (Phase 1)
**Depends on:** `PW-08` (reviewed & approved `done`)
**Linked Requirements:** `P08`, `P09`, `BR-02`, `BR-11`, `BR-12`, `BR-16`, `D21`, `D23`, `D24`

> **Scope discipline:** Private house photo uploads validated by actual decoded bytes/type/size (`JPEG`/`PNG`/`WebP`, `≤5 MB`, EXIF/GPS metadata stripped via `sharp`), stored behind an abstract `ObjectStorageProvider` port (local/in-memory fake for CI; S3-compatible Garage/R2/S3 for prod — **never MinIO** per `D21`), served strictly via authorized short-lived/proxied endpoints (no public URLs). Workspace-scoped search (`GET /workspaces/:workspaceId/search?q=...`) never returns another user's private notes, recognition, or foreign workspace data.

---

## 1. Interfaces & Schema

### 1.1 Database Migration (`0009-photos-search.ts`, timestamp `> 1735261200008`)
- `house_photos`:
  - `id uuid PRIMARY KEY`, `workspace_id uuid`, `house_id uuid`, `uploaded_by_user_id uuid`, `object_key text NOT NULL`, `content_type text CHECK (IN ('image/jpeg','image/png','image/webp'))`, `byte_size integer CHECK (byte_size > 0 AND byte_size <= 5242880)`, `width integer`, `height integer`, `archived_at timestamptz NULL`, `created_at timestamptz`.
  - Composite FK `(workspace_id, house_id) -> houses(workspace_id, id)`.
  - `UNIQUE (workspace_id, object_key)`.
- Optional `pg_trgm` or simple parameterized `ILIKE` search index on `houses`/`areas`/`households`/`family_members` (bounded `LIMIT 25`).

### 1.2 Storage Port & Photo Endpoints
- `ObjectStorageProvider` port (`putObject`, `getObjectStream`/`getObjectBuffer`, `deleteObject`) with `LocalDiskStorageProvider` (private non-public folder) for local dev/CI; S3-compatible adapter gated by env vars.
- `POST /workspaces/:workspaceId/houses/:id/photos` (`multipart/form-data`, max 5 MB, validate magic bytes + decode via `sharp`, re-encode stripping EXIF/GPS/XMP/IPTC, reject SVG/HTML/malicious payloads `422`).
- `GET /workspaces/:workspaceId/houses/:id/photos` — metadata list only (no raw storage paths or public URLs).
- `GET /workspaces/:workspaceId/photos/:photoId/content` — tenant-authorized stream with `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`.
- `DELETE /workspaces/:workspaceId/photos/:photoId` — removes record + best-effort object deletion (`404` for foreign tenant).

### 1.3 Search Endpoint & Web UI
- `GET /workspaces/:workspaceId/search?q=&areaId=` — workspace-scoped search across `buildings.label`, `houses.label`/`house_number`/`address`, `households.label`, `family_members.display_name`/`nickname`, and **only the requesting actor's own** `house_notes.body` (`author_user_id = actor.userId`, never matching other users' notes!). Returns `buildingId`/`houseId`/coordinates so tapping a result focuses the map.
- Minimal photo upload/preview inside `BuildingDetailSheet` + compact search box on `/workspaces/[workspaceId]/map`.

### 1.4 Acceptance Tests
- Reject spoofed extension/MIME (e.g. HTML/SVG/text renamed `.jpg`), oversized `>5 MB`, and corrupted bytes (`422`).
- Verify uploaded JPEG with embedded EXIF GPS tag has GPS metadata completely stripped after storage.
- Cross-tenant photo metadata/content/delete return `404`; responses include `Cache-Control: private, no-store`.
- Search scoped strictly to workspace; never leaks foreign user's `house_notes` (including owner query scenario); tapping search result centers map.
