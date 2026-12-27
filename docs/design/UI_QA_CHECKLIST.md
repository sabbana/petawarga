# UI acceptance & visual review gate
Run when each UI task completes and before release. Report actual commands, screenshots if appropriate (synthetic only), browser/viewport and result in harness/STATUS.md. Never mark unchecked cases done.

- [ ] Desktop 1440 / 1024: clear shell, map dominant, contextual panel not oversized, nav active, no unintended clipping.
- [ ] Tablet 768, mobile 390 / 360 / 320: readable navigation and toolbar wrap, no horizontal scroll, touch targets >=44px, mobile input >=16px, map buttons don't cover important details, safe-area behavior.
- [ ] Light/dark, focus/hover/pressed/disabled/loading/error/empty/unauthorized states. WCAG AA contrast targets 4.5:1 normal text, 3:1 large text/UI boundaries where applicable; actual contrast validated (map marks additionally shape/label).
- [ ] Keyboard traversal, Escape closes dialogs/sheet, focus restored, visible outline, aria labels for icon-only controls. Non-map route supports equivalent actions; screenreader usable, 200% zoom.
- [ ] UI matches tokens & screen order; no decorative filler/cards/gradients, consistent semantic buttons/labels, no raw errors or fake analytics.
- [ ] Default private and correct phase gating; other visibility modes not operational until approved. No resident data on unauthorized/shared screens, no hidden PII in DOM, requests/cache or telemetry. No fake local authorization.
- [ ] Discovery loading/retry/duplicate prevention, candidate verify/ignore, actual marker and polygon creation/edit/upgrade, stale viewport/cancel, provider error and attribution.
- [ ] House selection updates panel; search by authorized names; list-to-map focus; family groups, unknown names, separate private notes and recognition, own home independent.
- [ ] Real data state only after API success; network failure draft remains unsaved; version conflict and deletion handling. No optimistic false success.
- [ ] Recognition metrics sum across active residential houses, empty denominator 0%; candidate/ignored/archived excluded. Own-home marker does not infer recognition.
- [ ] User-approved provider integration and attribution; no mock geometry in production. No real data fixtures.
- [ ] Compare screenshots to prototype at desktop/mobile, document intentional differences and owner review. Do not require pixel matching when accessibility or rule correctness is at stake.
