# Screens and interaction contract (proposal)
Read PRD and BUSINESS_RULES first. These routes are frontend design suggestions, not API changes. Workspace id carried by authenticated routing; server verifies authorization independently. Use localization IDs if project adopts i18n.

## Layout reference
Prototype: desktop sidebar 172px, compact 60px at <=790px, detail pane 246px (219px compact), horizontal header then toolbar then dominant map. At <=620px navigation becomes compact horizontal and map/detail stack. Production desktop layout should retain the same proportions, with 240–300px optional detail pane and fluid map. On small screens, a collapsible detail sheet is preferred (proposal); preserve the prototype's stack as fallback; keep actions reachable. On desktop map fills available viewport height; mobile map >=350px when space allows. Avoid map covering nav or panel. At 360px/390px controls wrap, touch >=44px, enough gap for pinch/scroll, and input 16px. At 320px layout must remain usable without horizontal page scrolling.

### Navigation
| Menu / Proposed route suffix | Page purpose |
|---|---|
| /map | Default after onboarding; interactive map and context panel |
| /houses | Searchable registered residential houses |
| /people | Authorized family member directory |
| /insights | Recognition progress for user's selected area |
| /settings | Workspace, area preferences, map settings, privacy |
Onboarding: register/login -> private workspace -> set home (manual or optional GPS) -> define/select area -> optional discovery -> map. Allow skip area boundary/discovery where unavailable; prompt only when required.

## S01 Map (P02–P05)
Header: title Peta lingkungan and workspace/area; CTA Tambah rumah.
Toolbar: search by name/label, building/recognition filter (separate concepts in production), area switcher when multiple, Temukan bangunan. Map controls: zoom, locate me with permission, layer toggle (street/satellite only if approved), north/reset if needed, legend, attribution. Candidate overlay distinct from registered house; show limited display labels only after authorization. No family names in viewport payload. Zoom/pan and debounced bbox queries. Selection updates panel without navigating away; zoom to selected house from list. GPS denial -> manual focus option; provider outage -> explain and retry; no fake footprint results.
Map state: loading (existing authorized map, subtle spinner), empty (Tambah rumah), discovery pending (disable duplicate trigger and show status), success counts, partial failure/retry, provider unavailable, no authorized results, offline read-only no false saves. Map query abort stale viewport request. Preserve selected building when filter changes only if still visible, otherwise clear detail. Use keyboard-accessible house list alternative.

## S02 Building/house details (P04–P07)
No selection: prompt "Pilih bangunan". Candidate state: label "Belum diverifikasi", classification selector, register as residential or other, ignore/restore as allowed. No household UI for candidate/nonresidential. Registered house: label, area, recognition status, independent occupancy status, household and member counts, family groups, private note section, actions Edit informasi/Add family / recognition; household editing separate flow. Empty names allowed, no fabricated identities. Private notes lock text, only own notes and recognition. Multiple households grouped with each family name; no mandatory legal IDs. Display location/geometry only under access policy. Archive destructive actions explicit confirmation and dependencies.

## S03 Add/Edit mapping
Three clearly labeled methods: select footprint, draw polygon, drop pin. New house: choose method -> select/draw/pin on map -> review geometry/area -> classify/optional label -> save -> panel. Marker can be upgraded without identity change. Draw mode: cancel/undo vertices/finish, validate area and geometry on server, show actionable error. Selection candidate flow: choose category including Unknown; residential only creates one house. Existing mapped object retains version; concurrent edit shows conflict/reload rather than silently overwriting.
Prototype has simplified modal and simulated placement. Production must use the actual BR-04..07 lifecycle, not mock coordinates or hardcoded IDs.
Form state: disabled submitting, field errors linked to input, optimistic map preview clearly unsaved, save successful only after response, recoverable failure retains draft in memory, confirmation on discarding edits.

## S04 Houses
Search and filters (area/status/occupancy), list rows: label, area, recognition, number of active authorized members, action "Lihat peta". Compact table desktop optional; list cards mobile preferred. No giant action menu; clear empty states. Pagination/loading as API. No data leaks across filters/counts. Archive per BR.

## S05 People
Authorized resident list ordered/searchable by name or nickname. Rows: initials/avatar, name if known, relationship, house label only if policy allows; action "Lihat". No real PII in fixtures; no photo required. Unknown name state "Nama belum diketahui" only when an actual person entry exists. Household detail created via house page; move occupancy preserves history. Mobile list no horizontal tables.

## S06 Progres / insights
Three compact cards: mapped active residential houses, known, unknown (partial count in breakdown), distribution known/partial/unknown, percentage and scope text. Count excludes candidate, ignored and archived; total exactly sums recognition statuses. Default unknown if missing; own-home overlay must not automatically increment KNOWN unless status is KNOWN. 0 denominator = 0% per PRD. No invented chart trend/analytics. Provide optional area filter. Values fetched from authorized backend and tests match contract.

## S07 Settings
Private by default, show current workspace, preferred area/map layer. Phase 1 only private (other modes disabled with short "Tersedia pada tahap berikutnya" if visible; no fake switch), Phase 2 invited Shared, Phase 3 closed Community. Changing visibility requires explicit policy preview/actions and consent, no automatic sharing, confirm downgrade revocation. Notes, recognition and home location never shared. Privacy settings always default deny; backend authorization mandatory. Owner-only controls; don't show inaccessible functionality. No public resident map.

## Responsive checkpoints
320, 360, 390, 768, 1024, 1440 px and landscape. Shell uses fluid widths; menu labels readable, toolbar wraps; detail sheet anchored and dismissible, safe-area padding. Ensure fixed controls do not cover map at zoom/place/draw or hide confirmation. Test both themes, keyboard, pointer, touch, zoom 200%, long Indonesian names. All states and screens use same tokens.
