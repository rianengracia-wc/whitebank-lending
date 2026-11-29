## Context

Observed in the code, not assumed:

- `packages/base/src/reports/reports.service.ts` and `reports.controller.ts` (s10a): `@Roles('loan_ops_supervisor')` GET routes, SQL aggregates on request, a private `range()` that validates `from`/`to` (UTC days, 400 for a bad or reversed range) and also builds the submitted-applications CTE. `ReportsModule` is already wired in `apps/api`.
- The S8a tables (migration `1764006000000_collections.ts`): `collection_cases` (bucket, `overdue_amount numeric(18,2)`, `status` open or cured, `source`, `created_at`), `collection_contacts` (`case_id`, `outcome`, append-only), `collection_promises` (`status` open, kept or broken). A case is cured when its loan leaves the feed; a kept promise is one whose loan left the feed (`collections.service.ts`, feed load). The feed carries no payment amounts and no bucket history; the case history writes the bucket only on `opened` and `reopened`.
- `view_reports` is in `ROLE_ACTIONS` for `loan_ops_supervisor` only (`roles.ts`); `collections` has `work_collections` only. The BFF allow-list is one regex in `apps/backoffice/app/api/bff/[...path]/route.ts`; `lib/queries.ts` and `lib/resources.ts` hold the three report queries; `components/reports-screen.tsx` has a `ReportSection` component with its own loading, error and empty state per report.
- Money rule (AGENTS.md): decimal.js, never floats.

Specs relied on: `ops-reports`, `collections`, `access-control`, `external-ports` (the feed is simulated), `case-history` (not changed). The archived changes `2026-11-29-s10a-reports` and `2026-11-29-s8a-collections-core` were read first; their designs are the pattern.

## Goals / Non-Goals

**Goals:** one correct, read-only collections performance report for the supervisor, honest with 4 simulated cases, that keeps working when S8b adds booked loans.

**Non-Goals:** LND-RPT-004 (dropped whole, see D1), exports, charts, per-collector or per-channel splits, cash recovery, any change to S8a behaviour.

## Decisions

### D1. LND-RPT-004 is dropped whole
Vintage curves need an origination month per loan and its delinquency by months on book; roll rates need each loan's bucket at each feed load; the NPL ratio needs the whole portfolio balance. None exists: the feed holds delinquent loans only, the case history stores the bucket only when a case opens or reopens, and booked loans reach collections in S8b, not yet merged. A migration adding snapshots and an origination date would be inventing history for a four-loan simulated seed. Alternative: report "NPL ratio of the delinquent feed" (rejected: a ratio over a denominator that excludes the performing loans is a wrong number with a right name). Dropped whole and named in `docs/deferrals.md`; it needs S8b plus a bucket snapshot per feed load.

### D2. One route, one service method, SQL aggregates over a cohort of cases
`GET /reports/collections-performance` calls `ReportsService.collectionsPerformance(range)`. The cohort is `collection_cases` with `created_at` in the range (UTC days, A48; no range means all). One grouped query returns, per bucket: cases, cured cases, overdue sum, recovered sum (overdue of cured cases); a second returns contact counts (total and reached) and promise counts (kept, broken, open) joined through `case_id`, grouped by the case bucket. Reading by `created_at` and not by event time keeps one cohort for every figure (the alternative, each figure on its own event date, makes the rates divide unrelated populations). Source is ignored, so S8b cases are included without a change. `shortcut:` comment: on-request aggregates, no index or read model, as s10a.

### D3. Rates and money use decimal.js, `null` when the denominator is 0
Sums are `numeric` in SQL and read as strings. Ratios are computed in the service with `decimal.js` and rendered `toFixed(4)`; a zero denominator gives `null`, not `"0.0000"`, so "nobody was reached because nobody was called" is not shown as a 0% rate. Money is `toFixed(2)`. Totals are summed from the bucket rows in the service (decimal.js for money), so they equal the rows by construction. The contact rate is per contact, not per case, because the PRD gives no definition and per-contact is the standard collections figure; it is assumption A-S10c-1.

### D4. Few cases are flagged, never smoothed
`COLLECTIONS_REPORT_MIN_CASES = 10` in `packages/core/src/shared`; `lowVolume = cases < 10`. The seeded demo has 4 loans, so the screen says "Based on 4 cases: indicative only", and each rate is shown next to its counts. No figure is rounded up, padded or hidden.

### D5. Access, no new action
`@Roles('loan_ops_supervisor')` on the one `@Get`; `view_reports` already exists, so no `ROLE_ACTIONS` change and `roles.spec.ts` stays as is. GET only by construction (no write handler), tested like AC-RPT-10. The body carries aggregates only: no case id, account number, name, note or collector (AC-RPT5-09), so the supervisor's case visibility rule does not apply (A47).

### D6. The date-range validation is split out so it is reused, not copied
`range()` in `reports.service.ts` validates and also builds the funnel CTE. The validation is extracted into `parseRange(r)` returning `{ from, toExclusive, fromText, toText }`; `range()` calls it and behaves as before (the s10a acceptance suites prove it). This is the minimum change to avoid a second copy of the date rules; it is not a drive-by refactor.

### D7. The screen gains a fourth `ReportSection`
`lib/reports-model.ts` gets pure functions (rate to percent text, "n of m" figure text, empty and low-volume detection, bucket rows); `lib/queries.ts` and `lib/resources.ts` get `collectionsPerformanceReport(range)`; the BFF regex gains `collections-performance`; `reports-screen.tsx` adds the section after the decision mix. No fetch in components, no new page, no new nav entry (the Reports entry exists). A null rate shows "No data yet" with its counts, not 0%. The "Simulated" label is shown in the section header.

## Risks / Trade-offs

- Cure and recovery are "left the feed", not "paid": the feed has no payments. The overdue amount of a cured case is as of the last load that refreshed it. Stated in A-S10c-2 and on the screen note; cash recovery needs LND-CLX-008 and a payments feed.
- The cohort-by-creation-day choice means a long-lived case counts in the period it opened, not the period it cured. Accepted for one coherent denominator (D2).
- Four simulated cases make every rate coarse (0.25 steps). The low-volume flag is the mitigation; real figures need volume, and S8b adds booked loans.
- Aggregates scan collections tables tenant-wide; fine at demo volume, needs `collection_contacts (case_id)` and a tenant filter at scale (the tables already index `case_id`).

## Assumptions (to add to docs/assumptions.md)

- A-S10c-1: The report covers the collection cases created in the date range (UTC days). Contact rate is per contact: contacts with outcome reached, promise to pay or refused to pay over all contacts logged (the PRD gives no formula; this is the usual collections figure).
- A-S10c-2: Promise-kept rate is Kept over Kept plus Broken (Open excluded). Cure rate is cured cases over cases. Recovery is the overdue amount of cured cases (as of the last feed load that refreshed them) over the overdue amount of all cases; the feed has no payments, so it is the amount that cleared, not a cash receipt.
- A-S10c-3: A rate with a zero denominator is `null`, and fewer than 10 cases is `lowVolume`. The threshold is my proposal.
- A-S10c-4: The report is for the loan ops supervisor only, like the other reports (A47); the Collections role does not read it. LND-RPT-004 is dropped whole (D1).

## Existing tests affected

`apps/backoffice/reports-screens.test.tsx` and `lib/reports-model.test.ts` (four sections; existing assertions about the three stay), `apps/api/src/openapi.spec.ts` (the two route lists gain `GET /reports/collections-performance`), any test that reads the BFF allow-list. Not edited: the s10a acceptance suites (`s10a`, `s10a-independent`), the s8a suites, F1, F2, F6 (S3) and S3b suites. Not read yet and so unverified: whether a BFF allow-list unit test exists (task 1.4 greps for it).

## Worth adding later

LND-RPT-004 after S8b with a bucket snapshot per feed load, a payments feed for cash recovery, per-collector splits once assignment exists, an index at volume.
