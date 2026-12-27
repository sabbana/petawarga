# API contract (proposed v1)
Base /api/v1. JSON camelCase domain fields, except standard envelope in snake_case. OpenAPI maintained; generated or tested client. Session cookie proposed; CSRF on unsafe methods. Authenticated workspace routes always prefix /workspaces/:workspaceId (W below). Never accept actor or tenant override in body. IDs UUID. Version precondition via If-Match integer ETag (quoted); stale -> 409. GeoJSON standard coordinates [longitude,latitude].
## Response convention
```json
{"trace_id":"uuid","response_schema":{"response_code":"PW-HOUSE-200","response_message":{"id":"Berhasil","en":"Success"}},"response_output":{"detail":{"id":"uuid","version":1}}}
```
Lists use response_output.list = {content:[],pagination:{page:1,total:0,size:0,rows_per_page:25}}; page 1-based, max page size proposed 100; total/size counts authorization-scoped. Errors response_output.detail = {error_code,field_errors?}; never stack trace/PII. Status 400 malformed, 401 missing/expired session, 403 action denied on accessible workspace, 404 missing or inaccessible workspace/object, 409 stale/conflict, 422 invalid geometry/domain input, 429 limit, 503 provider unavailable. 201 create, 202 queued, 200 update/read/archive (with envelope). Do not expose provider raw error.
## Endpoints
| Method | Path | Contract / purpose |
|---|---|---|
| GET | /health/live, /health/ready | Health endpoints (not envelope required) |
| POST | /auth/register, /auth/login | email/password validated; secure session, no credential echo |
| POST | /auth/logout | revoke session |
| GET | /auth/me | own profile |
| GET/POST | /workspaces | list/create private |
| GET/PATCH | W | detail/name; phase 1 visibility change rejected |
| GET/POST | W/areas | tree/create {parentId?,kind,name,boundary?} |
| PATCH | W/areas/:id | versioned updates |
| POST | W/areas/:id/discovery-jobs | explicit trigger; Idempotency-Key UUID; 202 {jobId,status} |
| GET | W/discovery-jobs/:id | status, sanitized counts |
| POST | W/discovery-jobs/:id/retry | only failed; bounded and idempotent |
| GET | W/buildings?bbox=minLon,minLat,maxLon,maxLat&areaId=&state=&classification= | map viewport; minimal authorized fields, bounded response, truncated flag |
| POST | W/buildings | manual {areaId,classification,mappingMethod,geometry,label?} |
| GET/PATCH | W/buildings/:id | detail; geometry/version updates |
| POST | W/buildings/:id/classify | {classification,label?}; residential -> house atomically |
| POST | W/buildings/:id/ignore, /restore, /archive | state machine; dependencies checked |
| GET/PATCH | W/houses/:id | authorized detail/update label/address/occupancy |
| GET | W/houses | paginated; q,areaId,recognition,occupancy |
| GET/POST | W/houses/:id/households | list active/create household + occupancy {label?,startOn?,relation} |
| PATCH | W/households/:id | edit |
| POST | W/households/:id/move | {targetHouseId,startOn,relation}; transactional |
| GET/POST | W/households/:id/members | list/create {displayName?,nickname?,relation?,isHead?} |
| PATCH/DELETE | W/members/:id | edit/archive with version |
| PUT | W/houses/:id/my-recognition | {status,isHome?}; actor derived from session |
| GET/POST | W/houses/:id/my-notes | private notes |
| PATCH/DELETE | W/my-notes/:id | author-only |
| POST | W/buildings/:id/photos | authenticated multipart image, validated/re-encoded |
| GET/DELETE | W/photos/:id | authorized access/delete |
| GET | W/people?q=&page=&rowsPerPage= | authorized member search |
| GET | W/insights/recognition?areaId= | total,known,partial,unknown,percentage |
| GET/PATCH/DELETE | W/memberships, W/memberships/:id | Phase 2 OWNER/ADMIN member list/role/immediate revoke (uses /memberships to avoid clash with family_members W/members/:id) |
| POST/GET | W/invitations, W/invitations/:id/revoke, /invitations/accept | Phase 2 hashed single-use expiring invitations (SHARED mode only) |
| GET | W/audit-events | Phase 2 minimal security audit events (zero PII/tokens) |
| GET/PUT | W/sharing-policy | Phase 2 PW-13 default-deny category allowlist (OWNER write with If-Match incl. "0" initial version; rejects NOTES/RECOGNITION/IS_HOME) |
| GET/POST/DELETE | W/sharing-grants, W/sharing-grants/:grantId | Phase 2 PW-13 per-record consent grant/revoke (OWNER write; OWNER/ADMIN list; zero consent text in audit_events) |
| future | W/contributions, approve/reject | Phase 3 only |
Map responses use minimal features {buildingId,geometry,state,classification,houseId?,recognition?,isHome?,version}; no family names/photos/notes by default. Full detail fetched on user interaction. All write paths idempotent where specified, scoped by tenant, validated; limits finalized in assessment, no arbitrary hardcoding.
