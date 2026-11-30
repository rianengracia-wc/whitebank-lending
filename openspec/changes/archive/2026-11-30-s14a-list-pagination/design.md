## Context

No list route takes a paging parameter and no console list pages. Read for this design (all by opening the file, none from memory):

| Route (controller) | Service method | Body today | Order today | Screen |
|---|---|---|---|---|
| `GET /applications` (`applications.controller.ts`) | `ApplicationsService.list` | array | `created_at DESC`, no tiebreak | `applications-list.tsx`, `booking-queue.tsx` (both through `useApplications`) |
| `GET /queues/referral` (`referral.controller.ts`) | `ReferralService.referralQueue` | array | `referredAt` ascending, sorted in JavaScript after loading every Referred case | `referral-queue.tsx` |
| `GET /queues/approval` | `ReferralService.approvalQueue` | array | `updated_at DESC`, no tiebreak | `approval-queue.tsx` |
| `GET /queues/booking-failed` (`booking-queue.controller.ts`) | `BookingService.bookingFailedQueue` | array | `last_attempt_at ASC, a.id` | `booking-failed-queue.tsx` |
| `GET /queues/compliance` | `ComplianceService.queue` | array | `created_at DESC, id DESC` | `compliance-queue.tsx` |
| `GET /consent-records` | `ConsentsService.records` | `{ records, total }`, already `LIMIT 200` (`CONSENT_RECORD_LIMIT`) with `count(*) OVER()` | `changed_at DESC, application_id, type` | `consent-records.tsx`, under the Compliance queue |
| `GET /collections/queue` | `CollectionsService.queue` | `{ simulated, items }`, optional `bucket` | `days_past_due DESC, account_number` | `collections-screen.tsx` |
| `GET /rulesets/change-log` | `RuleSetsService.changeLog` | array | `created_at ASC, id ASC` | `rulesets-screen.tsx` (`ChangeLog`) |
| `GET /dev/booked-loans` (`booked-loans.controller.ts`) | `BookedLoansService.list` | `{ simulated, items }` | `created_at, account_number` | `demo-screen.tsx` |

The BFF (`apps/backoffice/app/api/bff/[...path]/route.ts`) forwards the query string (`url.search`) but returns only status, body and `Content-Type`, so a response header never reaches the browser today. `lib/api.ts` `api<T>()` returns only the body. `mockApi` in `test-support.tsx` finds a route by the exact `METHOD /path?query` string; `vitest.setup.ts` and `test-support.tsx` contain no `next/navigation` mock. Query-string DTO validation fails as 422 (`createValidationPipe`, `ValidationFailedException`), not 400. `ApplicationsService.load(ids, user)` fetches rows with `findBy(In(ids))` and builds maps; the caller must keep the page's order (task 2.2 checks that `load` returns in `ids` order and fixes it if not).

## Goals / Non-Goals

**Goals:** paging on every list that can grow without a human limit; nothing that exists today changes with no parameters; one pager, one paging model, one URL convention; each screen usable with 0, 1 and many rows.

**Non-Goals:** search, sorting by column, cursor paging, infinite scroll, paging inside a case, a total in the body of array lists, new routes, a migration, multi-tenant predicates (A14 shortcuts stay), changing F1, F2 or F6.

## Decisions

### 1. Which lists page and which do not

- **Page (9):** the nine routes above. Each grows with applications, bookings, consents, collections cases, the change log or booked loans, with no human limit.
- **Stay as they are, naturally short:** `GET /applicants`, `/products`, `/override-reasons`, `/rulesets/approvers` (seeded or configured, a few dozen at most); `/tenant-config`, `/holiday-calendar` (one tenant's settings); `GET /applications/:id/consents`, `/documents`, `/decision`, `/recommendation` (a few rows per case).
- **Stay as they are, because a screen needs the whole set:** `GET /rulesets` (versions). `rulesets-screen.tsx` computes `hasDraft` with `data.some(...)` over every version, and in-force markers per product, so a page would hide an existing draft and let a second one be started. Versions are made by maker-checker approval, one draft at a time, so they stay few. `GET /applications/:id/history`: `collapseAttempts` in `history-model.ts` merges contiguous retry rows, a page edge would split a run, and a case's history is bounded by its own lifecycle (a handful of entries, plus three per booking retry that a person starts).
- **Stay as they are, reports and aggregates:** `/reports/*`, `/collections/overview`, `/queues/booking-reconciliation` (a report with counts, not a list; its existing `shortcut:` comment already records "no paging" and docs/deferrals.md keeps it).

The change-log and history calls were named in the request; both decisions above are reversible by a later slice and are listed for the reviewer under Open Questions.

### 2. The paging contract

`PageQuery` in `packages/core` (`dto/page-query.ts`): `limit?: number` (`@Type(() => Number) @IsInt @Min(1) @Max(100)`) and `offset?: number` (`@IsInt @Min(0)`), constants `PAGE_MAX = 100`, `PAGE_DEFAULT = 25` (the console's default; the API has none, because no parameter means the full list as today), `TOTAL_COUNT_HEADER = 'X-Total-Count'`. A controller takes `@Query() page: PageQuery`; the existing validation pipe makes bad values 422 naming the field, which is what `ConsentRecordsQuery` already does. `ConsentRecordsQuery` and a new `ApplicationsQuery` extend `PageQuery`. `limit` without `offset` means offset 0; `offset` without `limit` is allowed and means "from there to the end" (the existing no-limit behaviour).

100 is the maximum because the heaviest row (`ApplicationDto` through `load`) costs about ten queries per page, not per row, and a page of 100 keeps one call well under the LND-NFR-002 target on the demo data set; a larger cap invites "give me everything" calls that put the problem back. A-S14A-1.

### 3. Total in `X-Total-Count`, bodies unchanged

Every answer of the nine routes sets `X-Total-Count`, with or without parameters (without: still the number of rows the caller may see; for the consent records that is the filtered total, 257 when 257 exist, even though the unpaged body holds at most 200). The body is untouched: an array stays an array so the F1, F2, F6, S3 and later acceptance suites, which read arrays, stay unedited. The object-bodied lists keep their fields; the consent records body `total` equals the header. A header was chosen over `{ items, total }` because wrapping the body is the one change that would break every array consumer.

Plumbing: each service gets one new method that does the work and returns `Paged<T> = { rows: T[]; total: number }`; the existing method stays and delegates (`(await xPage(...)).rows`); the expiry sweep (`expiry.expireDue()`, ADR-007 R4) moves into the Page method, so the list, referral, approval and Booking failed reads still run it first; so `income-verification.service.spec.ts` (which calls `referralQueue(PAOLO)`), the history specs and any other direct caller are untouched. The controller injects `@Res({ passthrough: true }) res` and a one-line helper `sendTotal(res, total)` in `packages/core` sets the header. Alternative considered: an interceptor reading a symbol off the result; rejected as indirection for nine call sites.

### 4. Stable order and how each query pages

Every order gets a final unique tiebreak (`id`). Offsets use SQL `LIMIT`/`OFFSET`, not slicing in memory.

- **Applications:** `ORDER BY created_at DESC, id DESC`, `getManyAndCount` with the existing role `WHERE`, then `load(pageIds)`; the result is put back in `pageIds` order.
- **Approval queue:** `updated_at DESC, id DESC`; `getManyAndCount`.
- **Referral queue:** today it loads every Referred case and sorts in JavaScript by `referredAt` read from `case_history`, which cannot page. The page's ids come from one SQL query that orders by the first Referred history time (`(SELECT min(created_at) FROM case_history h WHERE h.application_id = a.id AND h.to_status = 'Referred')` ascending, nulls first as the current `''` comparison puts them, then `a.id`), with `LIMIT`/`OFFSET` and a count; `rows()` then runs only for those ids. The existing index `case_history_application (application_id, id)` serves the subquery.
- **Booking failed, compliance, collections, booked loans:** the existing raw SQL gets `LIMIT $n OFFSET $m` and a final `, id` where the sort lacks one; the total is a separate `SELECT count(*)` over the same `FROM`/`WHERE`.
- **Consent records:** keeps `count(*) OVER()`. With no `limit` it keeps `LIMIT 200` (so AC-S10B suites and the 200-row rule hold); with `limit` and `offset` it pages the whole filtered set. `count(*) OVER()` returns nothing for a window past the end, so when the window is empty and `offset > 0` one `SELECT count(*)` supplies the total.
- **Change log:** an optional `order` (`asc` default, `desc`) is added to this one route so the console can show the newest changes first without an extra call; unpaged and ascending it is exactly today's answer. See AC-S14A-25. The console uses it, which changes the staff-workspace scenario AC-S9A-26 ("oldest first") to newest first: a MODIFIED block in this change carries the whole requirement. The `ruleset-publishing` requirement keeps the API default oldest first.

### 5. Applications get an optional `status` filter

`ApplicationsQuery.status` is `@IsIn(APPLICATION_STATUSES)`; the filter is an `AND` beside the role predicate, so it can never widen visibility.

### 6. The booking queue: status filter, each group pages on its own

`booking-queue.tsx` groups `useApplications()` rows into Ready to prepare, Waiting for approval and Booked on the client. Paging that one list would cut the groups short and give wrong counts (a page of 25 mixed rows holds an arbitrary share of each group). Two options were weighed: a status filter on `GET /applications` with one request and one pager per group, or a dedicated booking route. The filter wins: it adds no route (no allow-list entry, no route-list canary change, no new OpenAPI path), it is reusable, and the groups differ wildly in size (Booked only grows, the other two stay small), so independent paging is the right behaviour, not a compromise. Each group's count comes from its own `X-Total-Count`. Cost: three requests where there was one, against the 600 per minute limit (api-rate-limiting) that is no concern for one screen; the counts of the three groups can disagree for a moment while a status changes, and each refetches on the same invalidation. A-S14A-2.

### 7. Console structure (AGENTS.md layers)

- **`lib/api.ts`:** `apiPage<T>(path)` returns `{ body, total }`, `total` from `X-Total-Count` or `null` when absent. `api<T>()` is unchanged.
- **`lib/resources.ts`:** one typed function per paged call (`applicationsPage`, `referralQueuePage`, ...) returning `{ rows, total }`; a missing header gives `total = rows.length` (the consent records use their body `total`), which is what keeps every existing mocked test valid.
- **`lib/queries.ts`:** hooks take `{ page, size }` (and the filter): `useApplicationsPage({ status, page, size })`, `useReferralQueue(page)` and so on, with `placeholderData: keepPreviousData` so the list does not blank while the next page loads. Keys stay under their old roots (`['applications', 'list', status ?? 'all', size, page]`, `['queues', 'referral', size, page]`, `['collections', 'queue', bucket ?? 'all', size, page]`, `['consent-records', query, size, page]`) so the existing invalidations (`keys.applications`, `keys.collections`) refresh every cached page. The old unpaged hooks for the nine routes are removed where nothing else calls them (a grep in task 3.4).
- **`lib/shared/paging.ts` (pure):** `pageToRange(page, size)` giving offset and limit, `lastPage(total, size)`, `clampPage(page, total, size)`, `parsePaging(search, name)` with the invalid fallbacks, `pagingQuery({page,size})` giving `limit=..&offset=..`, and the wording (`showingLabel`, `pageLabel`). Unit-tested without rendering.
- **`lib/shared/use-paging.ts`:** `usePaging(name?)` returns `{ page, size, setPage, setSize, reset }`. Page and size live in the address: `page` and `size`, or `<name>Page` and `<name>Size` for the second list on one screen (the consent records use `consent`, the booking groups `ready`, `waiting`, `booked`). It reads `window.location.search` through `useSyncExternalStore` (server snapshot empty) and writes with `history.pushState` for a user move, so Back returns, and `replaceState` for a correction. It does not use `next/navigation`: the existing screen tests render without an app router and there is no mock, so a `useRouter` hook would break them, while `history` works in jsdom and Next keeps its own router in step with `pushState`. A change of filter, of size, or "Clear filters" calls `reset()` (page 1). Defaults are not written to the address (a clean URL stays clean).
- **Shrinking data:** a screen passes `total` back to the hook; when `page > lastPage(total, size)` and `total` is known, the hook corrects to the last page with `replaceState` (AC-S14A-19).
- **`packages/ui` `Pagination`:** props `{ total, page, size, onPageChange, onSizeChange, label, sizes? }`. A `nav` landmark named by `label` ("Applications pages"), "Showing a to b of n" in a `role="status"` polite region, Previous page and Next page buttons (`Button`, outline, `min-h-11`, disabled at the ends with `not-allowed` from the shared rules), "Page n of m", and a labelled "Rows per page" `Select`. With everything on one page it renders only the count line; with no rows it renders nothing. Stacks at phone width: the count line first, then the buttons and the select wrapping, no horizontal scroll. The component takes no data and no fetch.
- **`Select` moves to `packages/ui`.** Today `Select` and `inputClass` are in `apps/backoffice/components/shared/primitives.tsx`; `packages/ui` cannot import from an app, and the request asks for the shared `Select` inside the pager. They move into `packages/ui` (with `inputClass`), and `primitives.tsx` re-exports them under the same names, so no screen import changes and no screen test is edited. `globals.css` already has `@source '../../../packages/ui/src'`, so the classes are generated.
- **Screens:** each of the nine renders its count line and pager from the hook; the `n applications` line in `applications-list.tsx` and the group counts in `booking-queue.tsx` come from `total`. Empty states, error `Alert` and `Loading` are untouched.
- **BFF:** `forward` copies `x-total-count` from the API response onto the returned `NextResponse` when present. The allow-list needs no entry (the paths are unchanged) but `server.test.ts` gets cases: the query string reaches the API, the header comes back, a missing header is not invented, the near-miss paths are still 404.
- **`mockApi` in `test-support.tsx`** (a support file, not a test): the lookup tries the exact key, then the key without `limit` and `offset`, then without `status` as well (calls are recorded under the key without `limit` and `offset`); for an array reply it then applies `status`, `offset` and `limit` and sets `X-Total-Count` to the filtered length. That is what lets the existing component tests, which key `GET /applications` and mock arrays of at most a few rows, pass unedited with the new requests.

### 8. No migration

The paged queries add `ORDER BY ... LIMIT` and a count over tables that have no index on `applications.status` or `created_at` (`applications` has `(applicant_id, product_id)` and a partial `offer_expires_at` index only; `case_history` has `(application_id, id)`). This design does not prove one is needed: at demo volume a sequential scan is fast, and the count and the sort will show up in a load test, not in this slice (LND-NFR-002 and LND-NFR-004 stay Partial and Deferred). The walkthrough measures the paged applications call with 5,000 created applications and records the time in `docs/STATUS.md`; a figure over 100 ms opens an index follow-up for the main session (migrations are not for parallel agents). `docs/architecture.md` lists "no list indexes; counts scan" as a known limitation.

### 9. Walkthrough script, not a seeder

`scripts/walkthrough-applications.mjs --count N [--api URL] [--allow-remote]` signs in as the loan officer (username and password from `WALKTHROUGH_USER` and `WALKTHROUGH_PASSWORD`, never hardcoded or logged), reads `/applicants` and `/products`, and posts N applications through `POST /applications` with a small concurrency, cycling the seeded applicants so their different outcomes fill the referral, approval and compliance queues naturally. It refuses a host other than `localhost` and `127.0.0.1` without `--allow-remote`, honours the API's rate limit by pacing, and prints created and failed counts. It writes nothing to the database. Booking failed, booked and collections rows come from the existing demo steps (simulator switches, `docs/demo-script.md`); the walkthrough lists the steps.

### Existing tests

- **Unedited and green:** every `apps/api/src/acceptance/**` suite (F1, F2, F6, S3, S10b and the rest), the service specs, and every component and `lib` test except the one below. They keep passing because no parameter means the old body, and because `mockApi` serves the old keys and records each call under its key without `limit` and `offset` (so `api.sent('GET /consent-records?status=revoked')` and `api.sent('GET /collections/queue?bucket=31-60')` still match).
- **One edit expected, found in planning:** `apps/backoffice/components/case/ui-screens.test.tsx` line 297 (`prepare then reload`) asserts `api.sent('GET /applications').length` is 2, one read before and one after the action. The booking queue now reads three status-filtered pages per load, so the assertion becomes: each of the three `GET /applications?status=...` keys was read twice. Same intent (the queue is read again after the action), changed count. Done in the booking task, by the main session, and named in the PR.
- **Extended by added cases only:** `apps/backoffice/server.test.ts` (AGENTS.md proxy rule).
- **Change log order:** `rulesets-screens.test.tsx` `AC-S9A-26` mocks `GET /rulesets/change-log` with two entries and asserts the screen renders them in the order received; the mock ignores `order`, so the test stays unedited and green. The new request carrying `order=desc` and the pager are covered by the new `rulesets-paging.test.tsx` (AC-S14A-26). The comment above `ChangeLog` in `rulesets-screen.tsx` ("oldest first") is updated with the screen.
- **Checked, expected unaffected:** `apps/api/src/openapi.spec.ts` (route list; no route is added, only query parameters), `consent-screens.test.tsx` and `consent-model.test.ts` (the filter query string order is kept: filters first, then `limit` and `offset`, so the fallback key matches).
- **New:** the files named in `docs/acceptance/s14a-list-pagination.md`.

### Assumptions

- A-S14A-1: 100 is the maximum page and 25 the console default; sizes 10, 25, 50 and 100.
- A-S14A-2: three requests for the booking queue are acceptable under the rate limit.
- A-S14A-3: one tenant, so no tenant predicate is added to the paged SQL (the existing A14 `shortcut:` comments stay).
- A-S14A-4: totals are read in the same request as the page, without a shared transaction; a row created between the two can make the total one off for a moment, which the next refetch corrects.

## Risks / Trade-offs

- [Offset paging shifts when rows are added or removed between pages] → acceptable for staff queues; stable order and the id tiebreak prevent duplicates and gaps within a static set; a refetch on focus corrects the page.
- [`count(*)` and `ORDER BY` scan at volume] → decision 8: measured, indexes deferred to a follow-up, documented.
- [A paged referral query changes how the referral order is computed] → AC-S14A-09 pins the order including ties; the old JavaScript sort is removed, not kept beside it.
- [`history.pushState` and Next's router] → the hook is isolated and tested; the fallback if Next 16 mishandles a bare `pushState` is `replaceState` only (Back then leaves the page), recorded in `docs/STATUS.md` if used.
- [`Select` moving packages] → re-export keeps every import; `packages/ui` is built to `dist`, so `pnpm dev` and the gate must rebuild it before the app tests.
- [Booking queue counts from three requests can disagree briefly] → noted in decision 6.
- [Existing component tests key exact URLs] → `mockApi` falls back to the key without paging parameters; if a test still fails it is a finding, not an edit to that test.

## Migration Plan

No data or schema change. Deploy API first (the parameters are optional and the header additive), then the console. Rollback is a plain revert of either; the old console works against the new API and the new console works against the old API (no header gives one page of everything).

## Open Questions

- Should the case history panel and the rule-set versions list page as well? Recommendation: no (decision 1); the answer changes only two tasks.
- Decided with the user: the console change log is newest first (a log reads from the latest step), through the optional `order`; the API default stays oldest first.
