# PetaWarga — Agent Operating Contract

## Mandatory context
Before any task read README.md, docs/DECISIONS.md, docs/product/PRD.md, docs/product/BUSINESS_RULES.md, docs/architecture/ARCHITECTURE.md, docs/architecture/DATA_MODEL.md, docs/architecture/API_CONTRACT.md, docs/engineering/STANDARDS.md, docs/BACKLOG.md, harness/STATUS.md and harness/tasks.json. Read only the plan and code areas related to current task after that.
Source priority: explicit Product Owner-approved change > approved decision log and business rules > PRD/architecture/contracts > task implementation plan > implementation. If sources conflict, stop and log the conflict; don't invent a resolution. Proposed decisions are not approvals.

## Workflow
- Review repo status, current branch, existing conventions and dependencies. Do not overwrite user changes. Never commit secrets or real resident records.
- One approved task at a time. Check prerequisite task evidence. If no approval for PW-01, only assessment/doc work is allowed.
- Present assessment, scope, dependencies, expected files, test plan, risks and assumptions before implementation. For a new task, write a focused plan with interfaces and acceptance tests.
- Test-first where practical: failing regression test, minimal code, passing test, lint/typecheck/build, integration tests and documented manual verification.
- Preserve actual API response/error conventions and tenant authorization. Never remove validations to make tests pass, mark tests skipped without explanation, assume map coverage or fabricate metrics.
- No feature creep. Do not start Phase 2/3 features before their gates; keep only the schema/module seam required for future support.
- Update harness/STATUS.md, harness/tasks.json and relevant docs/DECISIONS.md only with verified facts. Log commands, outcomes, limitations, migrations and changed files; mark unexecuted tests explicitly.
- Use small commits; never commit unrelated work. No destructive production action or deploy without approval. At task completion provide summary, evidence, known issues, and next task. Stop for review before advancing.
- If collaborating with multiple agents: assign non-overlapping task/file ownership, use separate branches/worktrees, coordinate contract changes; lead integrates after independent review. Do not parallelize dependent migrations.
- Security block: do not proceed on cross-workspace leak, personal data exposure, unsafe share transition, destructive migration without recovery, or unresolved provider license/coverage. Report blocker and alternatives.
- Use official dependency documentation at implementation time. No guessed package APIs/versions. Maintain lockfile, never silently change provider or stack.
- No secrets, coordinates of real homes, identifiable names/photos or personal notes in fixtures, logs, screenshots or prompts. Synthetic fixtures only.

## Definition of done
Acceptance cases verified, tenant/permission negative tests passed, lint/types/build/test evidence recorded, affected docs/migrations updated, UI responsive and keyboard accessible, no unreviewed security/privacy issue, review approved. If tooling unavailable, status is blocked or in_review, never done.

## Frontend design contract — PetaWarga
Before any UI task, read docs/design/DESIGN_SYSTEM.md, SCREEN_SPEC.md, COMPONENT_SPEC.md, UI_QA_CHECKLIST.md, design-tokens.json and tokens.css. Review docs/design/prototype.html at relevant viewport widths when possible. Preserve approved product/business rules, privacy/security, phase gating and API contract above visual examples. Treat prototype as visual reference, not source code. All prototype data and geometry are synthetic; do not copy mock state/lifecycle into production.
Use map-first layout, semantic design tokens, Inter/system font, reusable shadcn-style primitives and Lucide icons, and actual MapLibre/provider integration as previously approved. Keep role/access/actor checks server-side. Every UI task includes responsive 320/360/390/768/1024/1440, accessibility and async state checks relevant to its scope. Document actual UI evidence and approved deviations in harness/STATUS.md. No arbitrary restyling, generic dashboard template, invented requirements or visual filler. Stop on conflict with approved spec and ask Product Owner.
