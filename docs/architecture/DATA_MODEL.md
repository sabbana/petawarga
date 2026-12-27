# Logical data model
Implementation via reviewed SQL/TypeORM migrations, PostgreSQL PostGIS. UUID primary keys; timestamptz UTC created_at/updated_at; workspace-scoped tables include workspace_id; tenant-aware composite foreign keys (workspace_id,id); mutable shared objects use version integer; archive timestamp rather than blind deletion. UTC storage, locale Asia/Jakarta presentation by default.
| Table | Important columns / constraints |
|---|---|
| users | email_normalized unique, password_hash or approved identity reference, display_name, status |
| sessions | user_id, token_hash unique, expires_at, revoked_at |
| workspaces | name, owner_user_id, visibility PRIVATE/SHARED/COMMUNITY default PRIVATE, version |
| workspace_members | workspace_id,user_id unique, role, status (ACTIVE/REVOKED); one owner; transaction ensures creator membership |
| areas | workspace_id,parent_id nullable, kind, name, boundary geometry(MultiPolygon,4326) nullable; normalize polygon; no cycle |
| buildings | workspace_id,area_id, state, classification, mapping_method, geometry geometry(Geometry,4326), version, archived_at; geometry type check and GiST; source geometry stored separately |
| building_sources | workspace_id,building_id,provider,external_id,source_geometry,source_revision,last_seen_at; unique(workspace_id,provider,external_id) |
| discovery_jobs | workspace_id,area_id,requested_by,status,cursor,attempts,processed_count,error_code,lease_expires_at,boundary_snapshot/provider config id, idempotency_key; unique active job per area; scoped key |
| houses | workspace_id,building_id unique, label nullable, house_number/address optional, occupancy_status, archived_at |
| building_profiles | workspace_id,building_id unique (1:1 optional), category_subtype nullable, operational_status, operating_hours nullable, contact_label nullable, short_description nullable, version, archived_at |
| households | workspace_id,label nullable, archived_at |
| house_holdings | workspace_id,house_id,household_id,relation OWNER/TENANT/OTHER/UNKNOWN,start_on,end_on; one active per household; interval constraints, transactional overlap check |
| family_members | workspace_id,household_id,display_name,nickname optional,relation optional,is_head boolean,archived_at; at most one active head |
| house_notes | workspace_id,building_id not null,house_id nullable,author_user_id,body; author-only (extended to all registered buildings in 0010) |
| house_recognition | workspace_id,house_id,user_id,recognition_status,is_home; unique(workspace_id,house_id,user_id); at most one is_home per user/workspace (RESIDENTIAL only) |
| house_photos | workspace_id,building_id not null,house_id nullable,uploaded_by_user_id,object_key private,content_type,byte_size,width,height; EXIF/GPS-stripped (extended to all registered buildings in 0010) |
| workspace_sharing_policies (Phase 2) | workspace_id unique, allowed_categories text[], version, changed_by_user_id, updated_at (added in 0012; missing row = default deny) |
| sharing_grants (Phase 2) | workspace_id,record_type,record_id,category,authorization_basis,granted_by_user_id,granted_at,revoked_at,revoked_by_user_id; unique active index uq_sharing_grants_active (added in 0012); no consent payload in audit logs |
| workspace_invitations (Phase 2) | workspace_id,invited_by_user_id,role(ADMIN/EDITOR/VIEWER),invitee_email_normalized nullable,token_hash unique(SHA-256),expires_at,used_at,used_by_user_id,revoked_at (added in 0011) |
| contributions (Phase 3) | workspace_id,building_id,submitted_by,base_version,validated proposed changes,status,reviewed_by,reviewed_at; no arbitrary JSON patch paths |
| audit_events (Phase 2; minimal events earlier) | workspace_id,actor_user_id,action,object_id,trace_id,outcome,created_at; zero PII/payload (added in 0011) |
## Enums
Area CUSTOM/VILLAGE/HAMLET/RW/RT. Building states CANDIDATE/REGISTERED/IGNORED; types UNKNOWN/RESIDENTIAL/COMMERCIAL/RELIGIOUS/PUBLIC_FACILITY/EDUCATION/STORAGE/OTHER. Methods PROVIDER/MANUAL_POLYGON/MANUAL_MARKER. Occupancy UNKNOWN/OCCUPIED/VACANT. Recognition UNKNOWN/PARTIAL/KNOWN. Discovery PENDING/RUNNING/SUCCEEDED/FAILED/CANCELLED. Visibility PRIVATE/SHARED/COMMUNITY; roles OWNER/ADMIN/EDITOR/VIEWER. Contribution PENDING/APPROVED/REJECTED/STALE.
## Invariants
DB checks + service transaction enforce BR-01..17. Candidate has no house; residential registered maps exactly one active house; changing class blocked if dependencies. Source unique id, source data never overwrites manual geometry. Spatial constraints include ST_IsValid, ST_SRID, not empty, bounds and compatible method; source geometry preserved. House hold end >= start; overlap prevented under row lock or exclusion constraint. Archived records excluded from normal queries. No PII fields beyond product needs; no real sample records. Policy/role tables introduced only when corresponding feature delivered; Phase 1 membership/visibility columns reserve seam but accept only PRIVATE.
