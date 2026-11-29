# Proposal

Ticket: none. Submission deliverables, no PRD requirement (LND-* ids: none; ROADMAP S4 maps 0 requirements). Supports the Mechanics submission quality score and ES-8 (transparency about simulated and incomplete, design notes).

## Why

The submission is due Tue 1 Dec 2026, 12:00. Design notes and AI evidence are required deliverables ("never cut" in docs/PLAN.md) and exist only as scattered docs and a 1,860-word working log. S0 to S3 are built, so the content is now stable.

## What Changes

- Add `docs/submission/design-notes.md`: at most 6 pages (excluding title and references), assembled from existing docs, no new analysis, structured per the `deliverables` skill (seven parts).
- Add `docs/submission/ai-evidence.md`: at most 500 words, condensed from `docs/ai-evidence.md` (which stays as the full log).
- Add `scripts/check-deliverables.mjs` and its test: fails when the evidence exceeds 500 words, the notes exceed the page budget, a required part is missing, or a relative link is broken.
- Wording fix, approved by the user: ADR-005 R2, assumption A15, docs/architecture.md and docs/ROADMAP.md say "database trigger" (what the migration uses) instead of "database rule"; no decision changes.
- Update `docs/STATUS.md` (S4 rows) and `docs/architecture.md` only if a stated fact is found wrong while assembling.
- Out of scope: Playwright e2e for F1 and F2 (P2, only if time allows, separate change), dev deployment and the video (held until the target is known), any app code, any edit to ADRs or other specs beyond the wording fix above.

## Capabilities

### New Capabilities
- `submission-deliverables`: the design notes and the AI evidence exist, stay within their limits, cover the required parts and cite only things that exist.

### Modified Capabilities
<!-- none -->

## Impact

`docs/submission/` (new), `scripts/check-deliverables.mjs` and test (new), `docs/STATUS.md`. No change to apps/ or packages/. Root config untouched (the existing CI step `node --test "scripts/*.test.mjs"` picks up the test; design.md decision 5).
