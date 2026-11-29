---
target: Documents panel on the case page
total_score: 22
max_score: 40
na_heuristics: 
p0_count: 1
p1_count: 3
target_identity: "file:C:\\wbc\\s5a-case-documents\\apps\\backoffice\\components\\documents-panel.tsx"
target_fingerprint: "sha256:3b171d5adf0ebbb778c2124794ace08cfb95c3b79c1eaa078507c8b685ecdc01"
target_path: "C:\\wbc\\s5a-case-documents\\apps\\backoffice\\components\\documents-panel.tsx"
timestamp: 2026-11-29T15-29-50Z
slug: apps-backoffice-components-documents-panel-tsx
---
Method: dual-agent, run one after the other because of memory (A: a156c3af41df12a15, B: aa02ac8f34f8c69c1)

# Critique: Documents panel (apps/backoffice/components/documents-panel.tsx)

## Design health score (Assessment A, before the fixes): 22/40, poor to acceptable

| # | Heuristic | Score | Key issue |
|---|---|---|---|
| 1 | Visibility of system status | 3 | Verify confirmed only by a hidden announcement and the badge |
| 2 | Match with the real world | 2 | "Keep until", "Virus scan: clean" are system language |
| 3 | User control and freedom | 2 | Verify has no undo; the brief called it reversible |
| 4 | Consistency and standards | 3 | Three nested disclosures |
| 5 | Error prevention | 3 | Verify beside Reject at the same weight |
| 6 | Recognition rather than recall | 2 | Upload type always defaulted to Valid ID |
| 7 | Flexibility and efficiency | 1 | No upload from a Missing row; two clicks to a download |
| 8 | Aesthetic and minimalist | 1 | Six same-size grey lines per row |
| 9 | Error recovery | 3 | Upload refusal sits away from the field |
| 10 | Help and documentation | 2 | Received vs Verified never explained |

## Design specificity verdict
Interchangeable with a generic admin checklist; the lending context (an audited file where verification is a decision of record) did not show in the form.

## Priority issues
- [P0] The required list collapsed at 1280 px: a side-by-side grid inside the case's 425 px left column left each row about 87 px (Assessment B measured 86.5 px, content spilling 9 to 81 px past the card). Fixed: the upload card now stacks under the list at every width (cards 423 px at 1280, 294 px at 375, 743 px at 1920, no spill).
- [P1] No hierarchy inside a row. Fixed: file first, then the review outcome, then who and when, then one quiet line with the simulated scan and the keep-until date.
- [P1] A Missing row was a dead end. Fixed: Upload (or Upload a new version for a Rejected row) on the row sets the type and moves focus to the file field; the type defaults to the first outstanding document.
- [P1] No direct path to the latest file. Fixed: Download on the row for its latest version.
- [P2] Silent Verify (the badge and review line show it; no undo for the same version). Open.
- [P3] The summary "1 of 3 verified" is not visible while the panel is closed. Open.

## Detector and browser evidence (Assessment B)
Detector: 0 findings (exit 0). Contrast: every measured text at least 4.96:1. Targets: every control 44 px high with a pointer cursor. Focus-visible outlines present. Console: no messages at 1280 or 375 px.

## Persona red flags
Alex: two clicks to download (fixed), no shortcut from a Missing row (fixed). Sam: role="group" label duplicates the heading; three nested disclosures; focus does not move after upload or verify. Casey: the panel is long on a phone; dates wrap to two lines.

## Minor observations
Retention shown to the minute; the "Latest" chip looks like a status; the upload card repeats the scan note.
