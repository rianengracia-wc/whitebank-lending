---
target: Reconciliation section on the Booking failed screen
total_score: 22
max_score: 36
na_heuristics: 5
p0_count: 0
p1_count: 1
target_identity: "file:C:\\wbc\\s6c-booking-reconciliation\\apps\\backoffice\\components\\booking-failed\\reconciliation-section.tsx"
target_fingerprint: "sha256:a645268881e140a1324e0b3059870190b56630d52fee09ab7229049783186076"
target_path: "C:\\wbc\\s6c-booking-reconciliation\\apps\\backoffice\\components\\booking-failed\\reconciliation-section.tsx"
timestamp: 2026-11-30T07-05-15Z
slug: booking-failed-reconciliation-section-tsx-81776d3c
---
Method: dual-agent (A: aca7cb59b9e5e46c7 · B: a51839614b6042668)

## Design Health Score (heuristic 5 n/a: read-only, no inputs or consequential actions)

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | No "as of" time on the report |
| 2 | Match System / Real World | 3 | "The core holds..." under a basis line that says it is not a comparison with the core |
| 3 | User Control and Freedom | 3 | Read-only; whole-row links with a way back |
| 4 | Consistency and Standards | 2 | Queue rows (name, amount, badge) and section rows (hash only) are two grammars for the same cases; outcome is bold text where the screen uses badges |
| 5 | Error Prevention | n/a | No inputs or actions |
| 6 | Recognition Rather Than Recall | 1 | Cases identified only by an 8-character hash |
| 7 | Flexibility and Efficiency | 2 | No ordering rule shown, no cross-reference between the three places a case appears |
| 8 | Aesthetic and Minimalist Design | 3 | Same case shown three times with no signal it is the same case |
| 9 | Error Recovery | 3 | Shared Alert with Try again; no next step for a finding |
| 10 | Help and Documentation | 2 | "consistent", "difference" not defined in one line |
| **Total** | | **22/36** | **Acceptable (61%)** |

## Design Specificity Verdict
Partly authored. The copy is specific to the product (Simulated tag, basis sentence, expected and found values). The visual form is a generic back-office list and does not use the queue's own vocabulary (name, avatar, amount, badge). Deterministic scan: impeccable detect on reconciliation-section.tsx and booking-failed-queue.tsx: 0 findings, no false positives. Browser measures: all text contrast at least 5.42:1, rows at least 44 px at 375, 1280 and 1920, pointer cursor, amber focus ring on every row link, no overflow, no console errors.

## What's Working
- Findings read as plain sentences with expected and found values; money goes through the formatter.
- The Simulated tag and the basis sentence meet the "simulated is never presented as real" principle without shouting.
- Responsive: no horizontal scroll, comfortable rows, same column and edges as the queue.

## Priority Issues
- [P1] Rows identify cases only by a hash. The queue above names the applicant with amount and term; the section shows only "Ref 274CBEA7". Fix: show the applicant name first with the ref secondary (needs a decision: AC-S6C-13 says the report carries no applicant name). Command: clarify, layout.
- [P2] Failed-booking summary outcome is bold text, not a badge, and sits far from its reason at 1920 px. Fix: StatusBadge for the outcome in a fixed first column, cap row width. Command: layout.
- [P2] Flat hierarchy: the counts line and the h3 look the same. Fix: stat row for the counts with the difference count in a problem tone, an hr between queue and section. Command: typeset.
- [P3] Wording collision ("The core holds..." vs "not a comparison with the core"); no as-of time; the section's "2" and the page header's "2" are different sets. Command: clarify.
- [P3] A green "Booked" badge beside two "does not match" findings reads as fine. Fix: a problem marker on the finding lines. Command: polish.

## Persona Red Flags
- Alex (power user): no cross-reference of the same case across the three lists; no full id to copy; no time stamp.
- Sam (accessibility): the row link aria-label ("Case 274cbea7, 2 differences") replaces the visible text, so the findings are not in the name (label-in-name); the section name reads "ReconciliationSimulated".
- Casey (mobile): the outcome drops below the attempts line though it is the key datum; the h3 wraps and splits the key number.

## Minor Observations
- The queue shows the idempotency key; the section omits it (intended: AC-S6C-13).
- At 1920 px a finding line is about 930 px wide.
- text-foreground/80 is used for both basis and attempts, so no gradation.

## Questions to Consider
- Should a person's name be required on every row, with the hash demoted?
- Does "2 with differences" need a stronger tone than a bold sentence?
- Does the failed-booking summary belong in the report when the queue already lists failures?
