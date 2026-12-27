# Frontend component system

Proposed placement under apps/web/src/components/{ui,layout} and apps/web/src/features/{map,buildings,houses,households,notes,recognition,workspace}. Align actual paths with approved repo conventions. Prefer shadcn/ui primitives, Lucide icons, MapLibre React integration assessed in PW-00. Do not install packages solely for this mockup. Components receive DTO/view-model data; do not access ORM or private records directly.

| Component | Inputs / state | Interaction and acceptance |
|---|---|---|
| AppShell | workspace summary, route, authorized nav | Sidebar active route, compact navigation at breakpoints, route focus management, workspace switch authorized |
| PageHeader | title, subtitle?, primaryAction? | 1 main CTA, wrap and no truncation of action |
| MapToolbar | query, areaId, filters, discoverState, permissions | Search debounced; clear/reset; distinguish candidates from recognition; discovery disabled while active |
| MapViewport | authorized features, bounds, selectedId, style, mode | MapLibre viewport, focus selected, attribution, zoom/device location, layers, route focus; no raw PII |
| FootprintLayer | geometry/state/classification/selectedId | Neutral candidate and colored registered geometry; selected outline; valid values from contract |
| HouseMarker | home overlay, recognition, label optional | Token/glyph styling; keyboard or list alternative; selected accessible state |
| MapLegend | visible semantic categories | Paired color/icon/label; no misleading count |
| BuildingDetailPanel | candidate or registered building summary, selectedId, onClose | Empty/select states; candidate classification separate; no household data on candidate |
| HouseSummary | label, area, recognition, occupancy, authorized counts | Recognition and occupancy independent; own home overlay separate |
| HouseholdSection | authorized households[] | Groups and active members; add/edit actions by permission; empty state |
| PersonRow | display name, initials, relation, optional authorized house | Compact, no PII in tooltip if field restricted |
| RecognitionControl | value UNKNOWN/PARTIAL/KNOWN, onSave, pending/error | Explicit status update, server result, error rollback; own home independent |
| PrivateNotePanel | current actor notes | Author-only; show lock; no content if access denied; API no-store |
| MappingModePicker | choice SELECT/DRAW/PIN | Enter explicit mode; instructions and cancel action; polygon editor separate |
| GeometryEditor | geometry draft, method, validity, error | Undo/cancel/finish, keyboard alternative pin/list where possible; preserve data on conflict |
| HouseForm | optional label, classification, version, geometry, errors | Validate DTO; success after API; use controlled field errors, mobile input >=16px |
| EntityList | paginated items, query, empty/loading/error | Accessible row actions; keyboard and touch; use server-side filters |
| StatusBadge | semantic category, optional label | Accessible text; no raw hex; consistent tokens |
| RecognitionSummary | total, known, partial, unknown, percentage | Assert sum, 0-state; no candidate counted; charts backed by same authoritative payload |
| WorkspaceVisibilityCard | current visibility, phase, auth, policy state | Only enabled features; no automatic publication; consent/confirmation/revocation flow |
| AsyncState | loading/empty/error/unauthorized/offline | Honest feedback, recovery or next action; no sensitive raw errors |
| ConfirmDialog | action title, consequences, callbacks, pending | Focus trap/restore, no destructive default, disable double submit |
| Toast/InlineMessage | outcome, copy | Status announcements via aria-live; errors inline; not the sole critical feedback |

## Interaction principles
- Use semantic button/link/input, accessible focus ring, keyboard and mobile pointer alternatives. No custom div-as-button.
- Keep selected map item highlighted and corresponding context panel synchronized. Close panel clears selection; on save update from response. Nonmap list route returns to correct map/focus. Handle unauthorized and deleted selection.
- Map state available in client view model only; persist filters locally only if non-sensitive. No personal records in localStorage/service worker cache. Auth/tenant permission decisions backend-owned.
- Avoid duplicated token styles and one-off components. Use small feature components with typed props, shared primitives, tests for visual states and interaction.
