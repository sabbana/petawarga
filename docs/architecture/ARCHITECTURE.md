# Architecture
## Proposed stack
Next.js + TypeScript (PWA, mobile map-centric), Tailwind/shadcn, MapLibre GL JS + Terra Draw candidate, NestJS modular monolith, PostgreSQL + PostGIS, TypeORM migrations with explicit SQL, private S3-compatible object storage; pnpm monorepo. Pin exact supported versions in assessment and lockfile. Node 22 candidate; validate release/support. No Redis, Kubernetes, microservices or external auth vendor required initially. Docker Compose local DB and object store (if approved). Same-origin path /api/v1 via reverse proxy. REST/OpenAPI, GeoJSON, cursor/page pagination.
## Logical flow
```mermaid
flowchart LR
    U[Browser PWA] --> W[Next.js]
    U --> M[Approved map tiles]
    W --> A[NestJS REST]
    A --> P[(PostgreSQL/PostGIS)]
    A --> S[Private object store]
    A --> J[Discovery worker]
    J --> F[Approved building footprint provider]
    J --> P
```
Never send resident names, notes or linked PII to map providers. Tile requests may reveal viewed areas to provider; disclose in privacy notice and review provider terms. No unauthorized cache/download of imagery. Use attribution visible in map. Browser map keys restricted by origin if applicable; secret keys backend only.
## Proposed layout
```text
apps/
  web/src/app/                # route groups auth, map, houses, people, insights, settings
  web/src/features/{map,areas,buildings,houses,households,recognition,notes,media,workspace}
  api/src/modules/{health,auth,workspace,areas,buildings,discovery,houses,households,recognition,notes,media,insights}
  api/src/common/{auth,tenant,errors,logging,validation}
  api/src/db/{migrations,data-source.ts}
packages/contracts/           # shared types/schemas, no ORM classes
infra/compose.yaml
docs/                       # spec and ADRs
harness/                    # task status and evidence
```
Modules own tables and expose application services, not cross-module repository access. Workspace service owns membership/role guard; calls query within workspace regardless of client input. House service owns residential link; discovery delegates building upsert. Household service owns occupancy transactions. Notes/recognition always include actor id. Search/insights read models apply authorization before querying/aggregating; never leak via counts. Media authorization checks parent + owner/share policy before issuing short-lived URL.
## Provider port
```ts
type Boundary = GeoJSON.Polygon | GeoJSON.MultiPolygon;
type Footprint = { provider: string; externalId: string; geometry: Boundary; sourceRevision?: string };
interface DiscoveryPage { items: Footprint[]; nextCursor?: string }
interface BuildingDiscoveryProvider {
  discover(boundary: Boundary, cursor?: string): Promise<DiscoveryPage>;
}
```
Capabilities: provider source attribution, supported coverage and stable IDs validated in assessment. Fake adapter deterministic for tests. Job claim via transaction and row lock; PENDING/RUNNING/SUCCEEDED/FAILED/CANCELLED, bounded retry and timeouts, persisted cursor, idempotent upsert; concurrent jobs per area prevented via constraint. Explicit user start, no background scraping. Retry failed pages with unique source identity. Never auto-merge manual houses by proximity.
## Spatial queries
Validate GeoJSON at HTTP and DB; use ST_IsValid, SRID 4326, GiST geometry index. Bounding-box filter then exact ST_Intersects, cap result; use geography for distance in meters; no lat/lon swapping. User-drawn boundary independent from official admin boundary. Use viewport debouncing, abort stale requests, clustered point view at low zoom; avoid sending full personal records via map tiles. Cap area/vertices/viewport/jobs via tested configuration.
## Security model
Session + CSRF (proposed); server resolves actor from session, workspace_id from route, membership every query; tenant-aware FK and unique indexes. Future RBAC policy evaluates action/membership/data category/record/actor before query & serialization. Default deny. Private photos use signed TTL or API proxy; no public bucket. Private note/recognition user filter even for owners. Visibility transitions transactional, audit without personal payload; stop cached responses after revoke. Future community approval uses record version check.
## Reliability
Structured logs trace_id/action/outcome/duration (no location/PII), readiness verifies DB, liveness no dependency, migration-only deploy step, no auto-sync, transactional mutations, restore drills. PWA cache only static shell; personal data no-store, no persistent offline DB. No write replay. Development synthetic fixtures only.
