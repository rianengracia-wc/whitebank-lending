## Why

The loan ops supervisor can read the origination reports (S10a) but cannot see how Collections performs: how often a collector reaches the borrower, how many promises to pay are kept, how many cases cure and how much overdue amount clears. The PRD lists this as a P1 report (LND-RPT-005) and the S8a collections data already holds everything it needs. Built as MVP scope (post-MVP slices count as MVP).

Ticket: none (this project uses no ticket keys). Requirement: LND-RPT-005 (LND-CMP-011 and LND-IH-007 are touched). Acceptance criteria: `docs/acceptance/s10c-portfolio-reports.md` (AC-RPT5-01 to 13; Must: 01 to 07, 09, 10, 13).

## What Changes

- **One read-only report** `GET /reports/collections-performance` for the loan ops supervisor only, with optional `from` and `to`: contact rate, promise-kept rate, cure rate and recovery, by bucket and in total, over the collection cases created in the range. Rates are decimal strings or `null` when the denominator is 0; money is an exact decimal string; a `lowVolume` flag is true under 10 cases.
- **A fourth section on the existing Reports screen**, Collections performance, under the same date range, with the "Simulated" label and its own loading, empty and error states.
- **Scope rule: LND-RPT-004 (portfolio quality) is dropped whole.** Vintage curves, roll rates and the NPL ratio need the origination month per loan, a bucket snapshot per feed load and the whole portfolio balance; the system holds none of them (the feed lists delinquent loans only, and booked loans do not reach collections until S8b). It is named in `docs/deferrals.md` and `docs/ROADMAP.md`, not half-built. The change keeps the name `s10c-portfolio-reports` because the slice plan uses it.
- **Does not depend on S8b.** The report reads `collection_cases` whatever their source, so it works on the four simulated loans now and picks up booked loans when S8b adds them. It shows counts next to every rate and says when there are few cases.
- **No change to** F1, F2 or F6 behaviour, the S8a routes, the existing three reports, roles or actions (`view_reports` already belongs to the supervisor only). No migration, no seed. **BREAKING**: none.

## Capabilities

### Modified Capabilities
- `ops-reports`: adds the collections performance report with its figures and edge cases (ADDED requirements), and the Reports screen requirement now covers four reports (MODIFIED, whole requirement restated).

## Impact

- `packages/core` (`shared`: report DTO, `COLLECTIONS_REPORT_MIN_CASES`), `packages/base/src/reports` (one service method, one route; the date-range validation is split out of `range()` so the new method reuses it), `apps/api` (route lists in `openapi.spec.ts`; no wiring), `apps/backoffice` (`lib/reports-model.ts`, `lib/queries.ts`, `lib/resources.ts`, BFF allow-list, `components/reports-screen.tsx`).
- Tests affected: `apps/backoffice/reports-screens.test.tsx` and `lib/reports-model.test.ts` (the screen has four sections), `apps/api/src/openapi.spec.ts` (route lists), the BFF allow-list test if one exists. The s10a, s8a, F1, F2, F6 and S3b acceptance suites run unchanged.
- Docs in the same PR: `docs/assumptions.md` (A-S10c-1 to A-S10c-4), `docs/STATUS.md`, `docs/ROADMAP.md` (RPT-005 Partial or In, RPT-004 Deferred with the reason), `docs/deferrals.md`, `docs/architecture.md` (the route), `docs/ai-evidence.md`. No change to AGENTS.md, `docs/adr`, `openspec/config.yaml`, agents or skills.
