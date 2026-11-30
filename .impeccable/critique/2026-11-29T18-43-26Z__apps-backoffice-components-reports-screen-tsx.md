---
target: Collections performance section on the Reports screen
total_score: 23
max_score: 32
na_heuristics: 7,10
p0_count: 0
p1_count: 1
target_identity: "file:C:\\wbc\\s10c-portfolio-reports\\apps\\backoffice\\components\\reports-screen.tsx"
target_fingerprint: "sha256:6f391ca74d385995b2fe13466216b7079650ac6090355fee028cc7b0206d55f4"
target_path: "C:\\wbc\\s10c-portfolio-reports\\apps\\backoffice\\components\\reports-screen.tsx"
timestamp: 2026-11-29T18-43-26Z
slug: apps-backoffice-components-reports-screen-tsx
---
Method: dual-agent (A: aaea2bf4766cd0dfd · B: aab523c173ea137b8)

# Critique: Collections performance section (Reports screen)

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | Simulated tag, low-volume note, loading and error states present; the note is not tied to the figures it qualifies |
| 2 | Match System / Real World | 3 | Collections jargon fits the audience; "Recovery 4%" is honest only through its detail line |
| 3 | User Control and Freedom | 3 | Read-only, shared date range, Retry |
| 4 | Consistency and Standards | 3 | Follows the other three sections |
| 5 | Error Prevention | 3 | Null shows "No data yet", never 0% |
| 6 | Recognition Rather Than Recall | 3 | Each rate sits next to its counts |
| 7 | Flexibility and Efficiency | n/a | Read-only report for one role |
| 8 | Aesthetic and Minimalist Design | 2 | Nine-column bucket table duplicates the headline figures |
| 9 | Error Recovery | 3 | Alert and Retry in the section; the other sections stay visible |
| 10 | Help and Documentation | n/a | The footnote is the only help needed |
| **Total** | | **23/32** | **Good (72%)** |

## Design Specificity Verdict
LLM assessment: mostly authored for this product (flat bordered cards, tabular numerals, a Simulated pill, honest footnote "not cash received"); it reuses the layout of the other sections, so it has no focal point (rates are body-size, per the One Figure Rule).
Deterministic scan: `impeccable detect` on reports-screen.tsx returned no findings (exit 0). Browser evidence (B) found three contrast failures (below) that the detector did not.
Visual overlays: not attempted.

## Priority Issues
- [P1] Contrast below WCAG AA (PRODUCT.md commits to 2.2 AA). Measured: the Simulated tag and the muted labels, detail lines and footnote at 4.22:1 (need 4.5:1; ink at 70% alpha on white); the "No data yet" value at 3.02:1 (ink at 60%). The 70% muted text is the pattern the other three sections already use, so it predates this slice; the Simulated tag and "No data yet" are new. Fix: a solid muted token that reaches 4.5:1 for the tag, the detail lines and "No data yet" in this section. Suggested: $impeccable colorize / polish.
- [P2] The bucket table has nine columns (eight measures) and overloads a reader looking for rates. Fix: fold kept/broken into one cell, or show per-bucket rates. Suggested: $impeccable distill.
- [P2] The low-volume note is a plain 14 px line and is easy to skip. Fix: a bordered or tinted note with an icon or a dot and words. Suggested: $impeccable clarify.
- [P2] "Recovery 4%" reads as cash recovered unless the detail line is read. Fix: label "Overdue cleared". Suggested: $impeccable clarify.
- [P3] "No data yet" gives no reason; add "1 promise still open". The 1920 px layout leaves wide gaps (the shell's 1600 px rule). The Totals row has no top border. A bucket with no case is silently absent.

## Persona Red Flags
Alex (supervisor reading rates): no per-bucket rate, so the table needs sums; denominators differ across the four rates (per contact, per case, per PHP) and nothing says so.
Sam (accessibility): table semantics, heading order and focus are fine (0 focus stops in the section, one h1 and an h2 per section, caption and scope headers); the contrast failures above; the Simulated tag is announced as bare text.

## What's Working
Honest copy ("indicative only", "No data yet", the footnote); counts beside every rate; semantic table with a clean card fallback at 375 px and no sideways scroll at 375, 1280 and 1920.

## Questions to Consider
If the four rates are the point, why is the table the biggest thing on the screen? With four cases, should the figures lead with counts and show a percent only past the threshold?
