# PW-07 Implementation Plan — Household Occupancy History & Family Members

**Task:** `PW-07` (Phase 1)
**Depends on:** `PW-06` (reviewed & approved `done`)
**Linked Requirements:** `P06`, `BR-08`, `BR-09`, `BR-10`, `BR-16`, `D14`, `D24`

> **Scope discipline:** Multiple households per house, separate occupancy history (`house_holdings`) with PostgreSQL `btree_gist` exclusion constraint (`[start_on, end_on)` half-open interval per `D24`/`C3`), atomic move without deleting history, progressive family member entry (no mandatory NIK/KK/phone/birth date/legal identity), max one active `is_head` per household. No private notes/recognition yet (`PW-08`).

---

## 1. Interfaces & Schema

### 1.1 Database Migration (`0007-households.ts`, timestamp `> 1735261200006`)
- Enable `CREATE EXTENSION IF NOT EXISTS btree_gist;` (per `D24`/`C3`).
- `households`: `id`, `workspace_id`, `label nullable`, `version`, `archived_at`, `created_at`, `updated_at`, `UNIQUE (workspace_id, id)`.
- `house_holdings`: `id`, `workspace_id`, `house_id`, `household_id`, `relation` (`OWNER`/`TENANT`/`OTHER`/`UNKNOWN`), `start_on date`, `end_on date nullable`, `CHECK (end_on IS NULL OR end_on >= start_on)`, composite FKs to `houses` & `households`, partial unique index for **one active occupancy per household** (`WHERE end_on IS NULL`), and GiST exclusion constraint preventing overlapping `[start_on, COALESCE(end_on, 'infinity'))` ranges per `(workspace_id, household_id)`!
- `family_members`: `id`, `workspace_id`, `household_id`, `display_name nullable`, `nickname nullable`, `relation nullable`, `is_head boolean DEFAULT false`, `version`, `archived_at`, composite FK to `households`, partial unique index `uq_household_single_active_head` (`WHERE is_head = true AND archived_at IS NULL`).

### 1.2 Endpoints
- `GET/POST /workspaces/:workspaceId/houses/:id/households` (POST atomically creates household + active `house_holdings`).
- `PATCH /workspaces/:workspaceId/households/:id` (`If-Match`).
- `POST /workspaces/:workspaceId/households/:id/end-occupancy` (per `D24`/`C6`, ends occupancy without deleting history).
- `POST /workspaces/:workspaceId/households/:id/move` (`{ targetHouseId, startOn, relation }` — atomically closes old `house_holdings` and opens new one; `404` on foreign `targetHouseId`).
- `GET/POST /workspaces/:workspaceId/households/:id/members` (unknown name allowed via optional nickname/label).
- `PATCH/DELETE /workspaces/:workspaceId/members/:id` (`DELETE` soft-archives per `D24`/`C9`, `If-Match`).
- Also enforce `BR-08`/`BR-10`: block setting `houses.occupancy_status = 'VACANT'` when active `house_holdings` exist (`409`), and block archiving/reclassifying a house with active `house_holdings` (`409`).

### 1.3 Acceptance Tests
- Multiple active households on the same house allowed.
- Atomic `move` closes old holding, opens new holding, keeps full history; rejects overlapping dates (`409`/`422`).
- Max one active `is_head` per household enforced by both service and partial unique index.
- No mandatory NIK/KK/legal fields; unknown name allowed.
- Setting house `VACANT` or archiving house with active occupancy rejected (`409`).
- Foreign IDs return `404`.
