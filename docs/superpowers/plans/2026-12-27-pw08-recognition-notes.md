# PW-08 Implementation Plan — Private Notes & Personal Recognition

**Task:** `PW-08` (Phase 1)
**Depends on:** `PW-07` (reviewed & approved `done`)
**Linked Requirements:** `P07`, `BR-10`, `BR-11`, `BR-16`, `D05`, `D24`

> **Scope discipline:** Actor-private notes (`house_notes`) and recognition (`house_recognition`: `UNKNOWN`/`PARTIAL`/`KNOWN` + independent `is_home`, max one per user/workspace). Hard-delete on user request (`BR-11`, `D24`/`C9`). Strictly filtered by `actor.userId` even for workspace owners (critical for Phase 2+). Include `recognition` and `isHome` on viewport `GET /buildings` scoped to the requesting user only.

---

## 1. Interfaces & Schema

### 1.1 Database Migration (`0008-recognition-notes.ts`, timestamp `> 1735261200007`)
- `house_notes`: `id`, `workspace_id`, `house_id`, `author_user_id`, `body text NOT NULL`, `version`, `created_at`, `updated_at`; composite FK `(workspace_id, house_id) -> houses(workspace_id, id)`.
- `house_recognition`: `id`, `workspace_id`, `house_id`, `user_id`, `recognition_status CHECK (IN ('UNKNOWN','PARTIAL','KNOWN'))`, `is_home boolean DEFAULT false`, `updated_at`; `UNIQUE (workspace_id, house_id, user_id)`, partial unique index `uq_house_recognition_single_home` ON `(workspace_id, user_id) WHERE is_home = true`.

### 1.2 Endpoints
- `PUT /workspaces/:workspaceId/houses/:id/my-recognition` (`{ status, isHome? }`) — actor always derived from session; atomically clears previous `is_home` flag for user/workspace when setting a new own home (or enforces single own home per `BR-10`).
- `GET/POST /workspaces/:workspaceId/houses/:id/my-notes` — strictly filtered by `author_user_id = actor.userId`.
- `PATCH/DELETE /workspaces/:workspaceId/my-notes/:id` — author-only (`404` if foreign author!), `DELETE` hard-deletes (`BR-11`).
- `GET /workspaces/:workspaceId/insights/recognition?areaId=` — total active registered houses, per-user `known`/`partial`/`unknown`, percentage (0% when total = 0, never `NaN`!). Excludes candidates and archived houses (`BR-10`).
- Extend viewport `GET /buildings` with actor-scoped `recognition` and `isHome`.

### 1.3 Acceptance Tests
- User A's notes & recognition never visible to User B (including workspace owner scenario at service/query level).
- At most one `is_home` per `(workspace_id, user_id)`.
- Recognition independent from `occupancy_status`.
- Empty denominator returns `0%` (not `null`/`NaN`).
- Hard delete removes `house_notes` row permanently.
