# AI agent handoff — UI design reference

Append the following section to the existing root AGENTS.md (do not overwrite existing rules):

---
## Frontend design contract — PetaWarga
Before any UI task, read docs/design/DESIGN_SYSTEM.md, SCREEN_SPEC.md, COMPONENT_SPEC.md, UI_QA_CHECKLIST.md, design-tokens.json and tokens.css. Review docs/design/prototype.html at relevant viewport widths when possible. Preserve approved product/business rules, privacy/security, phase gating and API contract above visual examples. Treat prototype as visual reference, not source code. All prototype data and geometry are synthetic; do not copy mock state/lifecycle into production.
Use map-first layout, semantic design tokens, Inter/system font, reusable shadcn-style primitives and Lucide icons, and actual MapLibre/provider integration as previously approved. Keep role/access/actor checks server-side. Every UI task includes responsive 320/360/390/768/1024/1440, accessibility and async state checks relevant to its scope. Document actual UI evidence and approved deviations in harness/STATUS.md. No arbitrary restyling, generic dashboard template, invented requirements or visual filler. Stop on conflict with approved spec and ask Product Owner.
---

## Copy-ready implementation prompt
You are the frontend engineer implementing PetaWarga. Read AGENTS.md, the current approved project task, the product/business/API specs and all UI design references under docs/design/. Open prototype.html as the approved visual direction; use it to match composition, hierarchy, colors, affordances, component density and responsive behavior, not code or sample logic. Identify differences between prototype and canonical business rules before implementation. Propose exact components/files, state and API connections, breakpoints, tests and accessibility checks. Implement only the current approved task. Use design-tokens.json and tokens.css (adapt into semantic Tailwind/shadcn theming) and reusable feature components. Use production data contracts/MapLibre integration, not mock geometry or hardcoded residents. Do not enable future features; do not create or change backend behavior without approval. After implementation run lint, typecheck, unit/integration/E2E and relevant UI QA, document actual results and screenshot evidence using synthetic fixtures, update harness, stop for review.

## User review: decisions and discrepancies
- Prototype exports original preview which contains simulated discovery, fake coordinates, a simplified form and memory-only data. Real provider/API and polygon editor are not implemented. Demo uses a status value for own home and counts it as known; production must follow BR-10, with separate isHome and recognition.
- Prototype settings radio options are visual simulation. Production Phase 1 must not enable Shared or Community until their approved gates.
- Mobile uses stacked details in prototype; collapsible bottom sheet is a proposed enhancement for real app, not a mandatory change to the prototype. Review before adopting.
- Exact responsive proportions/colors are taken from prototype, new minimum touch target/contrast/error tokens and component details are production recommendations. Review with Product Owner. No design file should supersede approved BR or release gates.
- The preview renderer output contains a sandboxed wrapper. Do not embed that wrapper into production application or treat it as a Next.js component.
