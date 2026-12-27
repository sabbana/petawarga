# PetaWarga — UI/UX Design System & Handoff v0.1
27 Desember 2026 · Companion to Developer Starter Pack v0.1

## Install in the project
Copy this pack's `docs/design/` into the existing PetaWarga repo root. Do not replace project AGENTS.md, product specs, or harness. Append the section in `docs/design/AGENT_HANDOFF.md` to AGENTS.md after review. Commit design files as a separate change before any frontend implementation. Use the prompt at the end of that file to brief the agent.

Open `docs/design/prototype.html` in a modern browser. This is the exported original interactive visual reference (not production source code). It contains synthetic names, schematic geometry and in-memory state. It does not connect to an API, actual map provider, or database. It must not be deployed as the PetaWarga product. Rendering uses the preview runtime; icon assets may require network availability. Do not copy the runtime wrapper into Next.js.

## Reference order
1. Approved business rules, PRD, architecture, API contract and phase gates are authoritative for behavior/security.
2. This design system is authoritative for the proposed visual baseline after approval.
3. The exported prototype is the source for composition, general tone and visual examples, NOT data model or business logic.
4. The agent must report conflicts before implementation. Never relax privacy/security to match visuals.

## Contents
- DESIGN_SYSTEM.md: principles, typography, colors & semantic tokens, spacing, UI tone.
- design-tokens.json: machine-readable design system tokens; lighter/darker palettes and semantic statuses.
- tokens.css: ready-to-adapt semantic CSS custom properties; map to Tailwind/shadcn.
- SCREEN_SPEC.md: IA, screen layout, flows, state/behavior.
- COMPONENT_SPEC.md: component inventory and contracts.
- UI_QA_CHECKLIST.md: responsive, accessibility, UX, and security visual acceptance tests.
- AGENT_HANDOFF.md: appendable instruction block, execution prompt, conflict handling.
- prototype.html: reference in browser.

## Status
Export generated from the original design. Design tokens and detailed production component rules are newly proposed; review with Product Owner. No real resident data is included. Browser visual testing was unavailable in authoring environment; source syntax and pack integrity verified. No Figma source or application code is included.
