---
target: s5b income check block, raised trigger, referral label
total_score: 25
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 1
target_identity: "file:C:\\wbc\\s5b-ocr-mismatch\\apps\\backoffice\\components\\documents-panel.tsx"
target_fingerprint: "sha256:4dd302c0f4a97707f5adb2016f71f589022190daae24e68f16f594f1d4472537"
target_path: "C:\\wbc\\s5b-ocr-mismatch\\apps\\backoffice\\components\\documents-panel.tsx"
timestamp: 2026-11-29T17-40-15Z
slug: apps-backoffice-components-documents-panel-tsx
---
Method: dual-agent (A: aabbf1b05a36f49d4 · B: aa00eeb408218839a), run one after the other.

## Design Health Score
| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | Chip, Current and Simulated are clear; the Documents summary ("0 of 2 verified") does not hint that a mismatch needs a decision. |
| 2 | Match System / Real World | 3 | Plain labels and signed difference; the 10% rule is not visible next to "Difference". |
| 3 | User Control and Freedom | 2 | "Upload again to retry" has no matching control on the row. |
| 4 | Consistency and Standards | 2 | "Latest" chip and "Current" text mean the same; the block rendered twice for one version (fixed). |
| 5 | Error Prevention | 2 | Verify is the loudest control under a mismatch. |
| 6 | Recognition Rather Than Recall | 3 | Figures sit with their labels. |
| 7 | Flexibility and Efficiency | 3 | Queue shows the trigger in words; no jump from trigger to the check. |
| 8 | Aesthetic and Minimalist Design | 2 | Duplicate block added about 150 px (fixed). |
| 9 | Error Recovery | 3 | Not read and unavailable carry a help line. |
| 10 | Help and Documentation | 2 | Nothing says what a mismatch means for the case. |
| **Total** | | **25/40** | Acceptable to Good |

## Design Specificity Verdict
Faithful to Ledger Desk (tint-pair chips with dot, tabular figures, quiet Simulated labels, plain words). Restrained rather than distinctive, which is right for an Operate surface. Deterministic scan: 0 findings in documents-panel.tsx, case-evidence.tsx, referral-queue.tsx; no false positives.

## Priority Issues
1. [P1] Duplicate income block (row and Versions list) at all widths. FIXED in this run: the Versions list renders the check only for earlier versions; verified live (one chip, one Current, one group) and by a new test.
2. [P2] "Latest" and "Current" are two markers for one fact. Open.
3. [P2] Verify is the loudest control under a mismatch (error prevention). Open.
4. [P2] No Upload new version control on a proof of income row once a file exists; the unavailable help text says to upload again. Open.
5. [P3] The raised trigger shows the raw mono code before the sentence; the Simulated label in the Simulated badge sits in the dd with no space for screen readers. Open.

## Evidence (Assessment B)
No horizontal overflow at 375, 1280, 1920. Contrast of every measured text at least 6.04:1. Download, Verify, Reject and the Versions summary are 44 px. Focus ring 2 px outline visible on all three buttons (global token about 2.8:1 on white, not specific to this change). Console clean. Layout check at 375, 768, 1280, 1920, 2560 on the referral queue and two cases: no failure from this slice; only the three 20 px decision radios of the existing Recommendation form.
