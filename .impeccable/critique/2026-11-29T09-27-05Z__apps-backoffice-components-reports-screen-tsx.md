---
target: Reports screen
total_score: 25
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 3
target_identity: "file:C:\\wbc\\s10a-reports\\apps\\backoffice\\components\\reports-screen.tsx"
target_fingerprint: "sha256:a8757a9fb0e87dbe8533606e36c08abde59cbcd6df603b8d610009af075a7fb1"
target_path: "C:\\wbc\\s10a-reports\\apps\\backoffice\\components\\reports-screen.tsx"
timestamp: 2026-11-29T09-27-05Z
slug: apps-backoffice-components-reports-screen-tsx
---
# Critique: Reports screen (/reports)

Method: dual-agent, run sequentially (single browser). Score 25/40 (heuristics 7 and 10 scored). Detector: 0 CLI findings; browser overlay 3 "nested cards" (details rows at reports-screen.tsx:197, reasons list at :242).

## Priority issues
1. [P1] No echo of the period or active state for "All time"; stale tables after a bad range.
2. [P1] Funnel columns overlap (referred then approved) and Overridden, Median, past target are undefined; Approved 2 vs Auto-approved 1 look inconsistent.
3. [P1] No hierarchy: the open-past-target referral count is the smallest text on the page.
4. [P2] Period form: no presets, date inputs not linked, focus stays on Show after an error.
5. [P2] Totals duplicates the single product; wide screens separate labels from numbers; Booked orphaned on phone.

## Strengths
Responsive tables to cards, specific error and empty states per report, solid accessibility basics.

## Personas
Ella: cannot tell the period, what Overridden means, or reach the cases. Sam: no disclosure marker on By user, no active state for All time. Casey: long scroll, SLA sentence detached.
