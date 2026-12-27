# Product requirements — PetaWarga
## Vision & personas
Help a resident learn the neighborhood progressively without collecting official population records. Primary persona: new resident mapping home and neighbors; secondary (later): trusted family collaborator, local community moderator.
Core success: user can create a private workspace, define RT and adjacent areas, discover building candidates, convert them to houses or other building types, add families and members, search, recognize and navigate back to homes.
Non goals: NIK/KK, official resident register, surveillance, live tracking, bulk promotion, finance/iuran, public personal data, government integration, offline multi-user sync, native app or microservices.

## MVP journeys / acceptance
| ID | Journey | Acceptance |
|---|---|---|
| P01 | Sign up/login/create workspace | New workspace PRIVATE and owner scoped; logout revokes session; other user cannot access it |
| P02 | Set home / define area | Current GPS requested only by explicit action; denial permits map search/manual; hierarchical area can be labels only or valid polygon; show accuracy where available |
| P03 | Discover buildings | User chooses valid boundary, starts bounded job; candidates previewed in viewport; progress/error/retry visible; no invented geometry |
| P04 | Map house | Select discovered building, draw polygon or drop marker; validate save; replace marker with polygon under same identity |
| P05 | Classify | Classify as RESIDENTIAL, COMMERCIAL, RELIGIOUS, PUBLIC_FACILITY, EDUCATION, STORAGE, OTHER or UNKNOWN; ignore candidate; only residential creates house record |
| P06 | Family | Add/edit household and members incrementally, unknown name allowed via optional label; multiple households per house; end occupancy without deleting history |
| P07 | Recognition / notes | User sets unknown/partial/known per house, marks own home separately, private notes; occupancy independent from recognition |
| P08 | Search | Find authorized houses/people by label or name/pseudonym; tap result focuses map; map filters by area/classification/recognition |
| P09 | Photos | Owner can attach/delete authorized house photos; default private, private signed access; no person photo in MVP |
| P10 | Insights | Counts of residential houses (not candidate buildings), per-user unknown/partial/known; empty denominator displays 0%; explicit filter scope |
| P11 | PWA & responsive | Mobile map-first, desktop map/list split, manifest and installability where supported; network loss warns and doesn't show false save success |
| P12 | Sharing (Phase 2) | Invite/revoke, OWNER/ADMIN/EDITOR/VIEWER, explicit field policies, no automatic sharing of private records |
| P13 | Community (Phase 3) | Closed membership approval, review contribution and reject/approve once; downgrade revokes access |
## UX/navigation
Map / Houses / People / Insights / Settings. Map toolbar: street/satellite, location, filter, add; bottom sheet: building/house details. Selected building distinct by outline; use text/icons in addition to color. Recognition UNKNOWN gray, PARTIAL amber, KNOWN green; own home blue overlay. Candidate neutral outline. Empty/vacant separate filter/status, never red solely because unknown.
Mobile 360px baseline, 44px tap targets, clear loading, provider attribution, error and retry; desktop keyboard accessible list alternative to map drawing. No decorative filler. Map on first screen; onboarding skippable where data unavailable. Design tokens neutral/slate + green accent, consistent typography and spacing, no generic dashboard clutter. Test mobile touch and narrow screens. No real personal data in demos.
## Product release gates
Phase 1: all P01–P11 acceptance cases; cross-tenant tests, geometry tests, provider POC and license approval, private media tests, backup restore check. Phase 2: P12 plus access matrix tests and transition revocation. Phase 3: P13 plus moderation/concurrent edits and consent review. Operational readiness required before production deployment.
