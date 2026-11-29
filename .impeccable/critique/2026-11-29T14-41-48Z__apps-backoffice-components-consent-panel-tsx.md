---
target: s10b consent screens
total_score: 27
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 2
target_identity: "file:C:\\wbc\\s10b-consent-management\\apps\\backoffice\\components\\consent-panel.tsx"
target_fingerprint: "sha256:ad557c02941d08d3bd4c6435f7926f9bcf62f030d574d9325f7d8e7c204bec63"
target_path: "C:\\wbc\\s10b-consent-management\\apps\\backoffice\\components\\consent-panel.tsx"
timestamp: 2026-11-29T14-41-48Z
slug: apps-backoffice-components-consent-panel-tsx
---
# Critique: s10b consent screens (case Consent section, Compliance consent records)
Method: dual-agent (A: design review, B: detector and browser evidence).
Score 27/40 (Acceptable, nearly Good). Detector: 0 findings in both files; one `straggler` on Joel's case page not traced to a consent element. Contrast AA pass.
P1: the F1 summary contradicted the consent list (fixed: hidden once any consent is changed). P1: the revoke dialog did not say what it blocks and said "cannot be undone" (fixed: names the six blocked actions, reworded).
P2: dialog opens on Cancel not the reason (needs shared ConfirmDialog in packages/ui, not changed); redundant text and ragged button widths (fixed: detail line without status word, nothing under "Not given", min-w-24, red left border on a revoked row).
P3: Compliance list scanability at 1920 px and no filter reset (deferred).
