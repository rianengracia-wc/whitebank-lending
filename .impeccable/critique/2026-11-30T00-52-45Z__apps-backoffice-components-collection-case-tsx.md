---
target: "s8b screens: /demo, /collections, booked case"
total_score: 21
max_score: 32
na_heuristics: 7,10
p0_count: 0
p1_count: 2
target_identity: "file:C:\\wbc\\s8b-booked-loans-collections\\apps\\backoffice\\components\\collection-case.tsx"
target_fingerprint: "sha256:0c302e8b1b248da10274227a6975e16c4d4258665e61ac0c02479d84c052eb58"
target_path: "C:\\wbc\\s8b-booked-loans-collections\\apps\\backoffice\\components\\collection-case.tsx"
timestamp: 2026-11-30T00-52-45Z
slug: apps-backoffice-components-collection-case-tsx
---
Method: dual-agent (A: design review, B: detector and browser evidence), run sequentially because both share one browser sign-in.
Target: /demo, /collections and the booked case page (s8b).
Score: 21/32 (heuristics 7 and 10 n/a), Acceptable close to Good. P0: 0. P1: 2 (fixed). Detector: [] and overlay "No anti-patterns found".
P1 fixed: (1) the case page's Missed installments and overdue figure disagreed with the history after a mark, now a note says the installment counts after the next feed load; (2) the demo success line was easy to miss, now a visible block under the button.
P2 fixed: the two "Mark missed" labels (the row button is now "Choose loan").
Left (P2/P3): stale field error stays after the field is fixed; booked tag close in tone to the seed tag and the row aria-label omits the source; focus ring 2.83:1 against white; error text not announced and dangling aria-describedby ids; demo form fields 771 px wide at 1920; phone tiles one column; empty sidebar for the demo operator; the Application line carries a spec footnote.
