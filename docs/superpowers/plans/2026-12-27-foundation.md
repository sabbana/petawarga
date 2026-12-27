# PetaWarga Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** PW-01 establishes a runnable, verified local monorepo foundation only.
**Architecture:** Next.js web and NestJS REST API in pnpm monorepo; PostGIS in Docker Compose; shared contracts and CI. No domain features yet.
**Tech Stack:** approved versions from PW-00 (Next.js, NestJS, TypeScript, pnpm, PostgreSQL/PostGIS, TypeORM).
**Spec:** docs/product/PRD.md; docs/architecture/ARCHITECTURE.md; docs/engineering/STANDARDS.md.

## Global Constraints
- Phase 1 private; no sharing endpoints before Phase 2.
- Exact versions and configuration caps approved in PW-00; no guessed package versions.
- No real resident data, secrets, production deploy or provider calls in CI.
- TypeScript strict, lockfile frozen in CI; migrations not auto-sync.
- Commands below become package scripts; adapt exact package manager bootstrap only if assessment approves and documents it.

## Review Focus
1. DB unavailable -> readiness 503, liveness 200 (Task 3).
2. PostGIS missing -> readiness 503 (Task 3).
3. Fresh DB migration actually enables spatial query, re-run safe (Task 2).
4. Missing mandatory env fails fast with no secret echo (Task 2).
5. Clean checkout passes frozen install and all scripts, no local env committed (Task 4).

## Precondition
- [ ] PW-00 docs/ASSESSMENT.md reviewed and approved; record versions, project scripts and decisions in docs/DECISIONS.md.
- [ ] Confirm clean repository and branch strategy, no conflicts. Do not execute if blocked.

### Task 1: Workspace scaffold
**Files:** root package.json, pnpm-workspace.yaml, pnpm-lock.yaml, tsconfig.base.json, .gitignore, .env.example; apps/web/package.json, apps/web/src/app/page.tsx; apps/api/package.json, apps/api/src/main.ts, apps/api/src/app.module.ts; packages/contracts/package.json, packages/contracts/src/index.ts.
**Interfaces:** package names @petawarga/web, @petawarga/api, @petawarga/contracts; root scripts lint,typecheck,test,test:integration,test:e2e,build,db:migrate (wire as tasks delivered).
- [ ] Add workspace smoke test asserting packages present and web root renders PetaWarga heading. Verify failure before scaffolding.
- [ ] Scaffold approved framework versions, strict tsconfig, env example no secrets, minimal web shell accessible heading and API entry. Contract package exports ApiEnvelope<T> matching API_CONTRACT (trace_id, response_schema, response_output.detail). Use no premature domain module.
- [ ] Run pnpm install and pnpm lint && pnpm typecheck && pnpm test && pnpm build; expect pass for scaffold tests. Commit: chore: scaffold petawarga monorepo.

### Task 2: Database and configuration
**Files:** infra/compose.yaml, apps/api/src/db/data-source.ts, apps/api/src/db/migrations/0001-enable-postgis.ts, apps/api/src/common/config/env.ts, apps/api/test/db.integration.spec.ts, apps/api/test/env.spec.ts.
**Interfaces:** validateEnv(input: Record<string,string|undefined>): AppConfig; configured DATABASE_URL and session-free health settings; data source CLI; root db:migrate.
- [ ] Write tests env_missing_database_url_rejected (no supplied secret echoed), postgis_migration_available (SELECT ST_SRID(ST_SetSRID(ST_MakePoint(110,-7),4326)) equals 4326 and postgis_full_version succeeds), migrate_repeat_no_pending (second migration run no pending). Use synthetic coordinates.
- [ ] Run pnpm test && pnpm test:integration; expect targeted tests fail before implementation.
- [ ] Define Compose approved PostGIS image pinned by assessment; healthcheck, isolated local DB volume, .env example; configure TypeORM synchronize:false, explicit migration CREATE EXTENSION IF NOT EXISTS postgis, no drop extension in normal rollback; review DB privileges. Implement config validation.
- [ ] Run docker compose -f infra/compose.yaml up -d db; pnpm db:migrate; pnpm db:migrate; pnpm test:integration; expect migration idempotence and all cases pass. Commit: chore: configure postgis migrations.

### Task 3: Health and readiness
**Files:** apps/api/src/modules/health/health.controller.ts, health.service.ts, health.module.ts, apps/api/test/health.e2e-spec.ts, apps/api/src/app.module.ts.
**Interfaces:** GET /api/v1/health/live returns 200 {status:"ok"}; GET /api/v1/health/ready returns 200 {status:"ok"} iff DB/PostGIS probe works, otherwise 503 {status:"unavailable"}; HealthService.ready(): Promise<boolean>.
- [ ] Add E2E tests health_live_independent_of_db (200), ready_postgis_ok (200), ready_db_down (503), ready_postgis_missing (503), no raw exception or DB URL in response. Simulate errors via injected probe and actual DB test for success.
- [ ] pnpm test:e2e; expect endpoint/probe cases fail before work.
- [ ] Implement bounded readiness query SELECT postgis_full_version(), catch with sanitized response; liveness independent; global prefix /api/v1; no authentication requirement only on health.
- [ ] Run pnpm test && pnpm test:integration && pnpm test:e2e; expect pass. Commit: feat: add liveness and readiness.

### Task 4: CI and local runbook
**Files:** .github/workflows/ci.yml, README.md, harness/STATUS.md, harness/tasks.json.
**Interfaces:** root commands pnpm lint, typecheck, test, test:integration, test:e2e, build, db:migrate; clean install via pnpm install --frozen-lockfile.
- [ ] Add CI using pinned approved Node/pnpm and ephemeral PostGIS; no production credentials. Run migration before integration tests.
- [ ] In fresh checkout/isolated worktree verify frozen install, lint, types, tests, build, no tracked .env or key. Run web and API and check web root and both health endpoints. Record real commands/results (not expected values).
- [ ] Update README with final local ports, commands/env/migration/cleanup. Update harness evidence and mark PW-01 in_review, not done until review approved.
- [ ] Commit: ci: verify foundation. Stop for review before PW-02.
