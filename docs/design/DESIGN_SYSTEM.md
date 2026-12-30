# PetaWarga Design System v0.1

## Design vision
Modern geospatial workspace with approachable, practical Indonesian UI. Map-first, mobile-friendly, calm and professional; avoid generic AI dashboard patterns. One focal point per view (map or task), labels and actions meaningful, not decorative.
- Map occupies dominant space; user selects a building, contextual panel reveals information.
- Progressive disclosure: show house summary first; household details, notes, geometry editor only on demand.
- Privacy-first: private workspace clearly marked, separate recognition/notes, authorized fields only.
- No filler badges, eyebrow labels, ornamental gradients, giant hero headings, glassmorphism, repetitive cards, arbitrary icons or redundant explanatory text.
- Light theme default if unset, dark theme optionally follows system preference. Do not invert map tiles artificially.
- No fake map data in production. Attribution and provider selection per PW-00.

## Color and semantic use
| Token | Light | Dark | Usage |
|---|---|---|---|
| background | #F7F9F8 | #151C19 | Shell, page background |
| surface | #FFFFFF | #1E2924 | Sidebar, panel, dialogs |
| foreground | #172E26 | #E8F1EB | Primary text |
| mutedForeground | #667B71 | #9EAFA5 | Secondary text |
| border | #E0E9E3 | #36473D | Panel dividers & borders |
| accent | #176448 | #90D8B0 | Links, active text, focus |
| accentSurface | #E7F3EB | #30483B | Selected navigation/soft badges |
| primary | #176448 | #A2D8B7 | Primary call-to-action |
| primaryForeground | #FFFFFF | #143126 | Primary button text |
| destructive (new recommendation) | #B42318 | #FCA5A5 | Destructive action / error; pair with accessible text |
| focusRing | #4A9E7A | #90D8B0 | Visible focus outline |

### Map semantic styles
| State | Color | Glyph/label |
|---|---|---|
| KNOWN | #22815C | House / Sudah dikenal |
| PARTIAL | #B88726 | House / Dikenal sebagian |
| UNKNOWN | #72847C | Question / Belum dikenal |
| Building CANDIDATE | #9BA49D | Neutral footprint/dot / Kandidat |
| Own-home overlay | #3976CA | Home / Rumah saya |
Unknown recognition != candidate state; own home != recognition enum; vacant != unknown. Own home overlay may visually take priority without changing recognition. Use outline/label/icon and accessible name to distinguish; no color-only differentiation. Occupancy status is separate text or filter. Candidate footprints remain subdued. Selected outline visible against imagery; don't recolor unrelated neighbors. Map fill colors may need a dark/satellite contrast variant, validated against actual tiles.

## Typography
**Geist** (PO-approved update 2026-12-27, replacing Inter; `Geist Mono` for audit codes/tokens/coordinates), `system-ui` fallback via `next/font/google`. Self-hosted automatically at build time by Next.js; fallback to system font if unavailable. `text-rendering: optimizeLegibility`, ligatures/kerning enabled, tight heading tracking (`-0.02em` on `h1`/`h2`), and `tabular-nums` on counts/metrics.
| Role | Size / line / weight |
|---|---|
| Page title desktop | 23px / 30px / 650–700 |
| Page title mobile | 20px / 28px / 650–700 |
| Panel heading | 17px / 24px / 650 |
| Section heading | 13–14px / 20px / 600–650 |
| Body | 14px / 20px / 400 |
| Label/button | 13–14px / 20px / 500–600 |
| Supporting | 12px / 17px / 400 |
| Map label | 11px min readable |
| Mobile input | >=16px / 24px / 400 |
Use sentence case. Numeric values tabular where useful. Avoid headings above 28px in normal app pages. No tiny text for essential instructions. Upgrade sizes of prototype-only microcopy for production.

## Space, radius, borders
4px base spacing: 4, 8, 12, 16, 20, 24, 32, 40, 48px (`--pw-space-1`..`--pw-space-12`). General form/panel padding 16–20px, section gap 20px (`space-y-5`). Control radius 8px, surfaces 10–12px, dialogs/sheets 14–20px, avatar circle. Border 1px; theme-aware surface shadows (`--pw-shadow-sm`, `--pw-shadow-md`, `--pw-shadow-floating`) for interactive cards and overlays. Desktop compact controls (36px min visual height), touch hit target >=44x44px. No excessive elevation; use dividers and `PageHeader` rather than nested cards.

## Mobile thumb zone & micro-interactions (D41)
- **Thumb Zone (`<= 620px`)**: Primary workspace navigation lives in a fixed 5-tab bottom bar (`64px` + `env(safe-area-inset-bottom)`) covering Peta, Rumah, Warga, Progres, Pengaturan, with a slim 48px top context bar holding Brand, workspace badge, Area quick link, and Privacy link. Primary map actions (`+ Tambah`/`+ Lapor` FAB, `44×44px` GPS and Fullscreen controls), fullscreen mobile draw toolbar, confirmation/create modals (bottom-anchored sheets with drag handle), and opt-in public incident reporting CTA (`< 640px`) anchor in the lower thumb zone while toasts clear `--pw-bottom-nav-height`.
- **Micro-interactions**: Tactile press (`pw-pressable`: `scale(0.97)` 140ms ease-out), subtle card elevation (`pw-card-interactive`), smooth modal/sheet/backdrop entrance (`pw-dialog-in`, `pw-sheet-in`, `pw-backdrop-in`), shimmer loading (`pw-skeleton`), and pending moderation pulse (`pw-badge-pulse`). Every motion utility disables automatically under `prefers-reduced-motion: reduce`.
- **Semantic color strictness**: All badges, status pills, surfaces, and alerts use semantic tokens (`--pw-surface-muted`, `--pw-success*`, `--pw-warning*`, `--pw-info*`, `--pw-destructive*`, `--pw-accent*`); zero raw light-only Tailwind palette utilities (`bg-green-50`, `bg-slate-100`, etc.) in UI components or helpers.

## Icons
Lucide (lucide-react, approved pinned version): map-pinned, map, house, users, chart-no-axes-column, settings, search, scan, plus, layers, locate-fixed, pencil, lock, building-2. Use 16–20px stroke icons, text for unclear actions, icon buttons with aria-label/tooltips. Never use only icon/color to indicate critical status.

## UI copy
Default Indonesian: Peta, Rumah, Warga, Progres, Pengaturan. "Tambah rumah", "Temukan bangunan", "Daftarkan sebagai rumah", "Simpan", "Coba lagi". Prefer simple verbs. Distinguish "Belum dikenal" vs "Belum diverifikasi". Error should explain recovery, not internal details. Don't imply official RT map or verified residency.

## Design token implementation
Use design-tokens.json as machine-readable reference and tokens.css as proposed CSS starter. Map to semantic Tailwind/shadcn theme; do not sprinkle literal color hex in React except map renderer expressions sourced from same token constants. Avoid duplicating token values. Build reusable primitives and feature components per COMPONENT_SPEC. Real UI uses Next.js/MapLibre and existing contracts; prototype uses Canvas only to show layout.
