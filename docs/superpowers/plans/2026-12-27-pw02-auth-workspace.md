# PW-02 Implementation Plan — Auth, Session, CSRF, Private Workspace & Tenant Guard

**Task:** `PW-02` (Phase 1)
**Depends on:** `PW-01` (reviewed & approved `done`)
**Linked Requirements:** `P01`, `BR-01`, `BR-02`, `BR-11` (actor derivation baseline), `BR-13` (PRIVATE default), `BR-14` (Phase 1 rejects non-owner access), `BR-16` (validation/logging/trace_id), `D05`, `D08`, `D10`, `D15`, `D17`, `D22`, `D23`, `D24`

> **Scope discipline:** Phase 1 PRIVATE workspaces only. No email verification/password-reset delivery yet (`D22`), no invitation/sharing/visibility-transition endpoints (`D08`). Always derive `actorId` from session, never from request body/query.

---

## 1. Architecture & Interfaces

### 1.1 Database Migration (`0002-auth-workspace.ts`)
Explicit SQL migration (`synchronize: false`, reversible `down()` only dropping newly created tables in reverse FK order when safe):
- `users`:
  - `id uuid PK`
  - `email_normalized text UNIQUE NOT NULL` (`LOWER(TRIM(email))`)
  - `password_hash text NOT NULL` (Argon2id via `argon2@0.45.3`)
  - `display_name text NOT NULL`
  - `status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','DISABLED'))`
  - `created_at timestamptz NOT NULL DEFAULT now()`
  - `updated_at timestamptz NOT NULL DEFAULT now()`
- `sessions`:
  - `id uuid PK`
  - `user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `token_hash text UNIQUE NOT NULL` (SHA-256 hex of opaque CSPRNG 32-byte token)
  - `csrf_token_hash text NOT NULL` (SHA-256 hex of session-bound CSRF token, or HMAC derived)
  - `expires_at timestamptz NOT NULL` (`14d` sliding, capped at `30d` absolute per `D23`)
  - `absolute_expires_at timestamptz NOT NULL`
  - `revoked_at timestamptz NULL`
  - `created_at timestamptz NOT NULL DEFAULT now()`
  - `last_seen_at timestamptz NOT NULL DEFAULT now()`
- `workspaces`:
  - `id uuid PK`
  - `name text NOT NULL`
  - `owner_user_id uuid NOT NULL REFERENCES users(id)`
  - `visibility text NOT NULL DEFAULT 'PRIVATE' CHECK (visibility IN ('PRIVATE','SHARED','COMMUNITY'))` (Phase 1 API rejects changes away from `PRIVATE`)
  - `version integer NOT NULL DEFAULT 1 CHECK (version >= 1)`
  - `archived_at timestamptz NULL`
  - `created_at timestamptz NOT NULL DEFAULT now()`
  - `updated_at timestamptz NOT NULL DEFAULT now()`
- `workspace_members`:
  - `id uuid PK`
  - `workspace_id uuid NOT NULL REFERENCES workspaces(id)`
  - `user_id uuid NOT NULL REFERENCES users(id)`
  - `role text NOT NULL CHECK (role IN ('OWNER','ADMIN','EDITOR','VIEWER'))`
  - `status text NOT NULL CHECK (status IN ('ACTIVE','REVOKED'))`
  - `created_at timestamptz NOT NULL DEFAULT now()`
  - `updated_at timestamptz NOT NULL DEFAULT now()`
  - `UNIQUE (workspace_id, user_id)`
  - `UNIQUE (workspace_id, id)` (tenant-aware composite FK seam for future tables per `D24`/`C12`)
  - Partial unique index: `CREATE UNIQUE INDEX uq_workspace_single_owner ON workspace_members (workspace_id) WHERE role = 'OWNER' AND status = 'ACTIVE'`

### 1.2 Shared Envelope, Error Filter & Logging (`apps/api/src/common/`)
- `errors/api-exception.filter.ts` + `errors/response-envelope.ts` — formats ALL non-health JSON responses in `API_CONTRACT.md` envelope (`trace_id`, `response_schema.{response_code,response_message}`, `response_output.detail`). Never emits stack traces, SQL details, password hashes, or session tokens.
- `logging/trace-id.middleware.ts` — attaches UUID `trace_id` (or validated inbound header) and emits structured JSON log `{ trace_id, action, outcome, duration_ms, service }` without PII/bodies/cookies/tokens (`BR-16`).
- `config/config.module.ts` — move `validateEnv` behind NestJS DI (`APP_CONFIG` token) instead of import-time execution in `app.module.ts`.
- `auth/` — `SessionGuard`, `CsrfGuard`, `@CurrentActor()` decorator.
- `tenant/` — `WorkspaceAccessGuard` (resolves `:workspaceId` UUID + active membership; returns **`404`** if missing or inaccessible per anti-enumeration `D24`/`C8`, **`403`** only for forbidden action on an accessible workspace).

### 1.3 New Dependencies to Verify (Node 26 ARM64!)
- `argon2@0.45.3` (verify ARM64 macOS & Linux CI prebuilds under Node 26 per `D15`)
- `cookie-parser` + `@types/cookie-parser` (verify latest compatible version via `npm view`)
- Verify `class-validator` DTOs with `whitelist: true` + `forbidNonWhitelisted: true` (reject unknown fields including `userId`, `ownerUserId`, `workspaceId`, `role` in request bodies).

### 1.4 API Endpoints (`API_CONTRACT.md` v1, prefix `/api/v1`)
| Method | Path | Auth | CSRF | Notes |
|---|---|---|---|---|
| `GET` | `/auth/csrf` | Public | No | Issues/returns CSRF token tied to session cookie (or pre-auth double-submit cookie) |
| `POST` | `/auth/register` | Public | Origin check | Validates email, password (`≥10` chars per `D23`), displayName; hashes with Argon2id; creates opaque session cookie (`HttpOnly`, `SameSite=Lax`, `Secure` in prod); returns `201` envelope (no passwordHash/token echo) |
| `POST` | `/auth/login` | Public | Origin check | Constant-time/generic `401` on bad email or password; rotates session token; sets cookie; `200` envelope |
| `POST` | `/auth/logout` | Session | Yes | Sets `sessions.revoked_at = now()`, clears cookie; `200` envelope |
| `GET` | `/auth/me` | Session | No | Returns own `{ id, email, displayName }` |
| `GET` | `/workspaces` | Session | No | Lists only workspaces where actor has `ACTIVE` membership (Phase 1: owner-only) |
| `POST` | `/workspaces` | Session | Yes | Transactionally inserts `workspaces (visibility='PRIVATE', owner_user_id=actorId)` + `workspace_members (role='OWNER', status='ACTIVE')`; returns `201` + `ETag: "1"` |
| `GET` | `/workspaces/:workspaceId` | Session + Tenant | No | `404` if missing or not active member; `200` + `ETag: "<version>"` |
| `PATCH` | `/workspaces/:workspaceId` | Session + Tenant | Yes | Requires quoted integer `If-Match` (`409` if stale); updates `name` only; rejects `visibility` change away from `PRIVATE` (`403`/`422`); increments `version` |

### 1.5 Security Defaults (`D10`, `D23`, `D24`)
- Cookie: `pw_session` (prod: `__Host-pw_session` with `Secure; HttpOnly; SameSite=Lax; Path=/`).
- CSRF: `X-CSRF-Token` header verified with `crypto.timingSafeEqual` + strict `Origin`/`Sec-Fetch-Site` check on all unsafe methods.
- Session TTL: `14d` sliding renewal (capped at `30d` absolute); revoked session immediately returns `401`.
- Anti-enumeration: Invalid UUID returns `400`; nonexistent or foreign `:workspaceId` returns `404` (same payload shape).
- Basic auth rate limit on `/auth/register` and `/auth/login` (in-memory sliding window for Phase 1 single-instance, pluggable interface).

### 1.6 Minimal Web UI (`apps/web/`)
- Auth shell pages: `/login`, `/register`, `/workspaces` (create/select private workspace, logout).
- Typed API client in `apps/web/src/lib/api-client.ts` sending `credentials: 'include'` and `X-CSRF-Token`, handling `401` redirect and `ApiEnvelope` errors without leaking raw traces.
- Mobile 360px baseline, keyboard accessible, clear error messages (`STANDARDS.md`).

---

## 2. Files Expected to Change / Add
- `apps/api/src/db/migrations/0002-auth-workspace.ts`
- `apps/api/src/db/data-source.ts` (register migration)
- `apps/api/src/common/{config,errors,logging,auth,tenant}/*`
- `apps/api/src/modules/auth/*` (entities, DTOs, service, controller, module)
- `apps/api/src/modules/workspace/*` (entities, DTOs, service, controller, module)
- `apps/api/src/app.module.ts`, `apps/api/src/main.ts`
- `packages/contracts/src/index.ts` (add auth & workspace response types)
- `apps/web/src/lib/api-client.ts`, `apps/web/src/app/{login,register,workspaces}/*`
- Tests: unit (`argon2`, token hash, CSRF, TTL, DTO whitelist), integration (constraints, single-owner partial index, transactional create, rollback), API E2E (2 users / 2 workspaces negative matrix, CSRF rejection, session rotation/revocation, stale `If-Match` `409`, Phase 1 visibility change rejected, body tenant/actor override rejected).

---

## 3. Acceptance Tests (Required Before `PW-02` `in_review`)
- `auth_register_login_me_logout_revokes_session` — register -> cookie set -> `/me` 200 -> logout -> `/me` 401
- `auth_login_rotates_session_and_rejects_bad_creds_generically` — invalid email & wrong password return identical `401` error code
- `auth_rejects_weak_password_and_unknown_dto_fields` — `<10` chars or `{ ownerUserId }` returns `400`/`422`
- `csrf_missing_or_mismatched_token_rejected` — `POST/PATCH` without/wrong `X-CSRF-Token` or bad `Origin` returns `403`
- `workspace_created_private_with_single_active_owner_atomic` — DB check: `visibility='PRIVATE'`, exactly 1 active `OWNER`
- `workspace_two_tenant_isolation_negative_tests` — User A cannot `GET/PATCH` User B's workspace (`404`), User B's workspace absent from User A's `GET /workspaces` list
- `workspace_patch_if_match_conflict_409` — stale ETag returns `409`
- `workspace_phase1_rejects_visibility_change` — `PATCH` attempting `SHARED`/`COMMUNITY` rejected
- `workspace_db_prevents_second_active_owner` — integration test asserts partial unique index violation
- `session_absolute_and_sliding_expiry_enforced` — expired session returns `401`
- `logs_and_errors_exclude_credentials_and_tokens` — grep captured log/response payloads for password/cookie/hash
- Full checks: `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm db:migrate` (x2), `pnpm test:integration`, `pnpm test:e2e`, `env -u NODE_ENV pnpm build`.

---

## 4. Risks & Checks
1. **Native `argon2@0.45.3` on Node 26 ARM64 + Linux CI:** Verify install/build on both macOS ARM64 (local) and `ubuntu-latest` (CI spec). If prebuild fails on Node 26, stop and propose fallback (`@node-rs/argon2` or Node `scrypt` only after PO approval!).
2. **`cookie-parser` + Express 5 (NestJS 12):** Verify types and middleware compatibility.
3. **Existing ports on dev Mac:** Keep testing against PG `5433` and isolated API/Web ports (`3101`/`3100`) if `5432`/`3000`/`3001` remain occupied.
