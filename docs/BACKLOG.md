# Implementation backlog
PW-00 assessment mandatory; explicit approval before PW-01. Dependencies refer to completed/reviewed tasks. Each row: deliverable, acceptance test focus. Write task-specific implementation plan before coding; no estimate promised.

| ID | Depends | Deliverable | Acceptance evidence |
|---|---|---|---|
| PW-00 | — | Assessment: repo, stack, providers, privacy, deployment, decisions | docs/ASSESSMENT.md with versions, provider comparison, synthetic footprint POC, attribution/license evidence, cost/limits, review blockers; owner approval |
| PW-01 | 00 | pnpm monorepo, Next/Nest, PostGIS, CI, contract harness | frozen install, health/live/ready, DB unavailable readiness, migration, lint/typecheck/test/build green |
| PW-02 | 01 | Auth + session + private workspace + tenant guard | login/logout, private default, two tenants inaccessible by ID/list, CSRF rejection |
| PW-03 | 02 | Area hierarchy & boundary editor | no cycle/cross-tenant parent, valid polygon, denied GPS fallback |
| PW-04 | 03 | Map UI + provider adapter/attribution + viewport + manual geometry | marker/polygon validation, mobile UI, stale query ignored, caps, optional satellite |
| PW-05 | 04 | Discovery job + candidate preview | stable provider id dedup on retry/concurrency, no overwrite manual edits/ignored, timeout and retry, fake provider test |
| PW-06 | 05 | Classification and registered house lifecycle | candidate unknown no house, residential atomic house, ignore/restore, geometry upgrade identity preserved, archive/reclassify blocked with dependencies |
| PW-07 | 06 | Household occupancy & family | multiple families, move transactional/no overlap, max one head, no mandatory IDs |
| PW-08 | 07 | Private notes and personal recognition | actor-only data incl owner, home uniqueness, vacant conflict, scoped counts and 0% empty |
| PW-09 | 08 | Secure house photos & search | reject malicious image and cross-tenant access, EXIF strip, search scoped, tap result map |
| PW-10 | 09 | Insights + PWA + mobile polish | counts exclude candidates/archived, installable shell, offline warning, no personal cache, keyboard/touch |
| PW-11 | 10 | Release gate phase 1 | all P01–P11, tests/security, provider/consent/retention approval, backup restore, staging smoke, manual QA; no production deploy without approval |
| PW-12 | 11 | Shared workspace & invitation lifecycle | expiration/replay, immediate revoke, role checks, private downgrade, no auto-restore |
| PW-13 | 12 | Field + per-record policy and audit | default deny, consent grant/revoke, actor-only fields, search/count/media protected, policy versioning |
| PW-14 | 13 | Phase 2 release gate | P12, full negative permission matrix, approved policy/retention |
| PW-15 | 14 | Closed community approval/discovery | closed membership and metadata-only discovery, no anonymous precise locations |
| PW-16 | 15 | Contributions & moderation | versioned proposal, permissions, stale conflict, idempotent approval |
| PW-17 | 16 | Phase 3 release gate | P13, moderation and privacy tests, operational approval |

Each task should include: references Pxx/BRxx, exact interfaces/paths, tests with names and assertions, commands, migration/recovery, dependency implications, review. Use harness/tasks.json for state; above table defines scope, not a fabricated estimate. If assessment changes stack or contract, document approval before implementation.
