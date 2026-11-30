---
target: Demo operator page Simulate a failure section
total_score: 25
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 2
target_identity: "file:C:\\wbc\\s12a-failure-switch-ui\\apps\\backoffice\\components\\demo\\demo-screen.tsx"
target_fingerprint: "sha256:65b2484ed30fd07e47fc438afa2b8dd2428b37d74c05c1f80d4eace87ba97a63"
target_path: "C:\\wbc\\s12a-failure-switch-ui\\apps\\backoffice\\components\\demo\\demo-screen.tsx"
timestamp: 2026-11-30T13-15-57Z
slug: apps-backoffice-components-demo-demo-screen-tsx
---
Method: dual-agent (A: a813d60dd1f178c8a, B: af85f63f552d7fd63)

Score 25/40 (Acceptable). Heuristics: H1 2, H2 2, H3 3, H4 3, H5 3, H6 2, H7 2, H8 2, H9 3, H10 3.

Design specificity: copy is product-specific; layout and state design are generic admin panel. Armed state has no visual language.

Priority issues:
- [P1] Armed state is plain text and sits apart from its button (at 1280 px the Bureau row sits under the Core button). Fix: state chip beside each button, other four switches in a smaller list.
- [P1] No live announcement; focus is lost when Clear disables itself (native disabled reported by A; B reads aria-disabled with disabled false, so this part is unconfirmed).
- [P2] Button labels are 55 to 59 characters and wrap at 375 px. Fix: "Fail the next booking", "Fail the next bureau check", keep the 3-call text in the effect line and chip. Note: the labels are exact per the brief and AC-S12A-02 and 03.
- [P2] Page intro joins two unrelated tasks; the section pushes Booked loans down.
- [P3] Re-pressing an armed button silently resets to 3; Clear has no success feedback.

Detector: CLI 0 findings; overlay 1 nested-cards on the missed-installment result banner (S8b code, not this slice), judged false positive.
Contrast: body 13.5:1, helper text about 5.2:1 (estimate), focus ring amber 2px about 4.8:1. Targets 44 px.
