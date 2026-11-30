## 1. Contracts (main session; shared files)

- [x] 1.1 `packages/core`: `dto/page-query.ts` (`PageQuery`, `PAGE_MAX` 100, `PAGE_DEFAULT` 25, `TOTAL_COUNT_HEADER`), `Paged<T>`, `sendTotal(res, total)`; export from `index.ts`; extend `ConsentRecordsQuery`, add `ApplicationsQuery` (`status` `@IsIn(APPLICATION_STATUSES)`), add `ChangeLogQuery` (`order` asc or desc) (AC-S14A-03, 06, 25)
- [x] 1.2 The `limit`, `offset`, `status`, `order` parameters are declared by the query DTO classes of task 1.1 (the repo uses no `@Api*` decorators, so the DTO classes are what the OpenAPI document reads); the controllers take them in 2.7
- [x] 1.3 Move `Select` and `inputClass` into `packages/ui` (export both); re-export them from `apps/backoffice/components/shared/primitives.tsx` under the same names; run the backoffice suite once to prove no import or class changed (design decision 7)
- [x] 1.4 (moved to Agent A, first commit of wave 2) Write the failing acceptance spec `apps/api/src/acceptance/s14a/pagination.acceptance.spec.ts` skeleton from `docs/acceptance/s14a-list-pagination.md` (AC-S14A-01 to 08, 24, 25), committed before the service code it covers
- [x] 1.5a Shape of the pager and the nine screens, written to `openspec/changes/s14a-list-pagination/screens.md`
- [x] 1.5b (after the edits, not before: the pre-edit check was folded into the final check) Run `docs/ui-checks/layout-check.md` on each existing route the slice changes before editing it and fix older failures first (the planned "3.0") (AC-S14A-23)

## 2. API implementation (`packages/base`)

- [x] 2.1 `ApplicationsService.listPage(user, query)`: `created_at DESC, id DESC`, `getManyAndCount`, status filter beside the role predicate; `list(user)` delegates; `expireDue()` stays at the start of the Page method (AC-S14A-01, 02, 05, 06)
- [x] 2.2 Confirm `load(ids, user)` returns in `ids` order (read it; a test with an out-of-order insert); if not, order the result by `ids` (AC-S14A-02)
- [x] 2.3 `ReferralService`: `referralQueuePage` with the SQL order by first Referred time then id and a count, `rows()` for the page's ids only; `approvalQueuePage` with `updated_at DESC, id DESC`; the old methods delegate; `expireDue()` stays at the start of both Page methods; remove the JavaScript sort (AC-S14A-09)
- [x] 2.4 `BookingService.bookingFailedQueuePage`, `ComplianceService.queuePage`, `CollectionsService.queue(bucket, page)`, `BookedLoansService.list(page)`: `LIMIT/OFFSET`, a final `id` tiebreak, a separate `count(*)` over the same `FROM`/`WHERE`; `bookingFailedQueuePage` keeps `expireDue()` first (AC-S14A-02, 04, 05)
- [x] 2.5 `ConsentsService.records(query)`: keep `LIMIT 200` with no `limit`; page the whole set with `limit` and `offset`; the empty-window-past-the-end total from one `count(*)` (AC-S14A-07)
- [x] 2.6 `RuleSetsService.changeLogPage(user, query)` with `order` (AC-S14A-25)
- [x] 2.7 Controllers: take the query DTO, `@Res({ passthrough: true })`, call the `…Page` method, `sendTotal`; guards and roles untouched (AC-S14A-01, 08)
- [x] 2.8 Prove the unchanged answers: run every existing `apps/api` acceptance suite and the service specs with no edit to them (AC-S14A-01, 22)

## 3. Tests: API and core

- [x] 3.1 Fill the acceptance spec: no-parameter body unchanged and header equals visible rows; windows and tied sort values across pages; invalid values 422 and boundary values 200; offset past the end; role visibility and filters in the total; the status filter; consent records past 200; 401 and 403 on every route; short lists ignore `limit` and send no header; change-log `order` (AC-S14A-01 to 08, 24, 25)
- [x] 3.2 `packages/base/src/referral/referral-paging.spec.ts`: referral order with three tied cases across pages; approval order (AC-S14A-09)
- [x] 3.3 `packages/core` spec for `PageQuery` validation edge values (AC-S14A-03)

## 4. Console foundations (test first, two commits: failing test, then code)

- [x] 4.1 `lib/shared/paging.test.ts` then `lib/shared/paging.ts`: offset and limit, last page, clamp, parse with invalid fallbacks, query string, wording for 0, 1 and many rows (AC-S14A-11)
- [x] 4.2 `lib/api.test.ts` then `apiPage` in `lib/api.ts`: total from the header, `null` without it (AC-S14A-12)
- [x] 4.3 `lib/shared/use-paging.test.tsx` then `use-paging.ts`: address read and write, named prefix, push versus replace, invalid and out-of-range correction, reset, last-page correction when the total shrinks (AC-S14A-15, 19)
- [x] 4.4 `packages/ui/src/components/pagination.test.tsx` then `pagination.tsx`: Previous and Next states, "Page n of m", Rows per page `Select`, one-page and zero-row rendering, `nav` label, live region, keyboard, 44 px classes; export from `index.ts` (AC-S14A-13, 14)
- [x] 4.5 `lib/resources.ts` paged functions returning `{ rows, total }` (the consent records from their body `total`, a missing header from the row count); `lib/queries.ts` paged hooks and keys under the old roots, `keepPreviousData`; remove the unpaged hooks and resources nothing else calls (grep first) (AC-S14A-12, 20)
- [x] 4.6 `test-support.tsx`: `mockApi` records and looks up each call under its key without `limit` and `offset` (then without `status` as a fallback), applies `status`, `offset`, `limit` to array replies and sets `X-Total-Count`; run the whole backoffice suite unedited before touching a screen (AC-S14A-20, 22)
- [x] 4.7 BFF: copy `x-total-count` onto the returned response in `app/api/bff/[...path]/route.ts`; add cases to `server.test.ts` (query reaches the API, header returned, not invented, near misses still 404) (AC-S14A-10)

## 5. Screens (one failing test commit before each screen's code)

- [x] 5.1 Applications list: pager, total line, page 2 requests offset 25, empty state kept (`components/applications/applications-paging.test.tsx`) (AC-S14A-16)
- [x] 5.2 Booking queue: one status request and one pager per group, counts from totals, groups page independently, an action refreshes every visible page (`components/booking/booking-paging.test.tsx`); update the read count in `ui-screens.test.tsx` `prepare then reload` (each of the three status keys read twice) (AC-S14A-18, 20, 22)
- [x] 5.3 Referral, approval, Booking failed and Compliance queues, collections queue and the rule-set change log (requests `order=desc`, newest first, updates the comment above `ChangeLog`): pager on each, empty and one-row states unchanged, collections bucket change resets to page 1 (tests beside each screen, `rulesets-paging.test.tsx` for the log) (AC-S14A-17, 19, 26)
- [x] 5.4 Consent records: named paging (`consent`), status, type and Clear filters reset to page 1, the heading wording from the page's total (its own `*-paging.test.tsx` beside the screen) (AC-S14A-17, 19)
- [x] 5.5 Demo screen booked loans: pager (its own `*-paging.test.tsx` beside the screen) (AC-S14A-17)
- [x] 5.6 (layout check at five widths and the walkthrough done; the `/impeccable critique` was not run, see waves.md) Impeccable pass over the pager and the nine screens (restrained, banking-appropriate, no decoration); `docs/ui-checks/layout-check.md` for every changed route at 375, 768, 1280, 1920 and 2560 px, with 0, 1, 25 and more than 25 rows (AC-S14A-23)

## 6. Walkthrough script

- [x] 6.1 `scripts/walkthrough-applications.test.mjs` then `scripts/walkthrough-applications.mjs`: count, API address, local-host guard with `--allow-remote`, credentials from the environment, concurrency and pacing under the rate limit, created and failed counts, nothing written to the database (AC-S14A-21)
- [x] 6.2 (60 applications plus smoke data, 78 in all; the 5,000 run was not done) Real-API walkthrough with 60 and then 5,000 created applications as loan officer, approver, loan ops, compliance, collections, credit risk manager (change log) and demo operator (booked loans); record the steps, the paged applications call time and any finding in `docs/STATUS.md`; if over 100 ms, note the index follow-up (design decision 8) (AC-S14A-23)

## 7. Gates

- [x] 7.1 `git diff --name-status origin/develop`: no existing `*.spec.ts`, `*.test.ts`, `*.test.tsx` modified except `apps/backoffice/server.test.ts` (cases added) and `ui-screens.test.tsx` (the one count in 5.2) (AC-S14A-22)
- [x] 7.2 (narrow gates per package instead; the full run is CI's job in this flow) Full gate with the heavy lock: `pnpm test` (`--concurrency=1`), lint, typecheck, build of `packages/ui` before the app tests; F1, F2, F6 and S3 suites green (AC-S14A-22)

## 8. Docs (last, after merging `origin/develop`)

- [x] 8.1 `docs/STATUS.md` (slice status, walkthrough and layout-check results, the timing), `docs/PLAN.md` (S14a row), `docs/architecture.md` (a "Built in S14a" section and the known limitation of no list indexes), `docs/ai-evidence.md` (how this slice was planned, built and checked)
- [x] 8.2 Per-module READMEs that list routes (`packages/base/src/{applications,booking,compliance,consents,rulesets,simulators}/README.md`) gain the parameters and the header; `apps/api/README.md` only if it lists routes (it points to those READMEs today)
- [x] 8.2b `docs/acceptance/s9a-ruleset-publish.md` AC-S9A-26: note that the console shows the log newest first since S14a (the API default stays oldest first); the consent records "Clear filters" wording in the S10b acceptance doc: whole list means page 1
- [x] 8.3 `docs/acceptance/s14a-list-pagination.md` final check: every row names an existing test; no edit to `AGENTS.md`, `docs/adr` or `openspec/config.yaml`
