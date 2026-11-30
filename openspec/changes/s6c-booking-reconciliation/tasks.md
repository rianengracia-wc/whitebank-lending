# Tasks

Conventions. Scenario names in `specs/` carry the AC id they serve; a test task covers every scenario of the listed AC ids, with the test named by that id, written before the code it tests (it fails first). Acceptance file: `docs/acceptance/s6c-booking-reconciliation.md`. Database for tests: your own, `whitebank_test_s6c`. Narrow gate only.

Shared files, owned by the main session only: root config, `pnpm-lock.yaml`, `apps/api/src/app.module.ts` (not touched), `packages/base/src/booking/booking.module.ts` (one exact edit, task 1.2), `docs/STATUS.md`. No migration, no seed, no new role or action, no change to `packages/contracts`. Do not edit AGENTS.md, `docs/adr`, `openspec/config.yaml`, agent files or skills. Do not push.

Parallel plan (for `/plan-change`): group 1 serial (main) -> group 2 in parallel: 2 reconciliation API (A), 3 backoffice (B, after 1.1 fixes the DTO) -> 4 docs and checks (main).

## 1. Contracts freeze

Owner: main session, serial. Folders: `packages/core`, `packages/base/src/booking` (module only), `apps/api` (route lists), `apps/backoffice` (shared lib files).

- [x] 1.0 Open `approvals.service.ts` and the booking approval path and confirm how `offered_amount` is set for an approved or counter-offered referral (design "not verified yet"); record the answer in design.md. The report does not depend on it, but the doc must not claim it unread.
- [x] 1.1 `packages/core/src/shared`: `RECONCILIATION_CHECKS` (the seven codes), `ReconciliationFindingDto` (`code`, `message`, `expected`, `found`), `ReconciliationCaseDto` (`applicationId`, `status`, `findings`), `BookingFailedOutcomeDto` rows (`applicationId`, `attempts`, `lastFailureReason`, `outcome` `still_failed` | `booked_after_retry` | `other`, `status`) and `BookingReconciliationDto` (`simulated: true`, `basis` sentence, `generatedAt`, `checked`, `consistent`, `mismatches`, `failed: { total, stillFailed, bookedAfterRetry, rows }`). Money strings, integer counts. No name, key or note field.
- [x] 1.2 `packages/base/src/booking/booking.module.ts`: add `BookingReconciliationService` to `providers` with one exact edit; check the result for a duplicate.
- [x] 1.3 `apps/api/src/openapi.spec.ts`: add `GET /queues/booking-reconciliation` to the two route lists (the one exact-list canary).
- [x] 1.4 `apps/backoffice/lib/resources.ts`, `lib/queries.ts`: `bookingReconciliation()` and `useBookingReconciliation()` with their query key; the BFF allow-list regex gains `booking-reconciliation` (`app/api/bff/[...path]/route.ts`) and `server.test.ts` gets its GET 200 case and a POST 404 case.
- [x] 1.5 `apps/backoffice/test-support.tsx`: add the `GET /queues/booking-reconciliation` default (an empty report) to `mockApi`, overridable per test (D8), so `booking-failed-screens.test.tsx` keeps its alert counts without edits.
- [x] 1.6 grep for any other test that enumerates the queue routes or the BFF allow-list, and update only what enumerates them.

## 2. Reconciliation API (AC-S6C-01 to 15)

Folder: `packages/base/src/booking` and `apps/api` acceptance tests. Depends on 1.1 and 1.2.

- [ ] 2.1 Write the failing tests first: API acceptance `apps/api/src/acceptance/s6c/booking-reconciliation.acceptance.spec.ts`: AC-S6C-01 (Maria and Joel booked through the API, consistent), 02 to 08 (build each disagreement with SQL on the simulator tables and the booking request; the decision record is append-only, so a case with no or a decline record is built by inserting the application directly), 05 including the one-centavo and the correct `20000.10`/7 and `99999.99`/37 loans, 03 with the `failure_after_commit` switch then the retry, 09 (several findings, two identical reads), 10 (timeout then retry booked; a retry that fails again, attempts read from the stored row), 11 (empty database), 12 (row counts, `updated_at`, history and a lapsed offer unchanged), 13 (`simulated`, basis sentence, no name or key anywhere in the body), 14 (loan ops and supervisor 200; the seven other roles 403; no token 401), 15 (POST, PUT, PATCH, DELETE refused, rows unchanged).
- [ ] 2.2 Unit test of the pure `checkCase` function (both sides of every check, exact decimals, one centavo, null offered terms) and of the failed-booking outcome mapping.
- [ ] 2.3 `booking-reconciliation.service.ts`: the fixed set of read queries, the in-memory join, `checkCase`, decimal.js sums, the summary, ordering by case creation then id, `simulated: true`, `generatedAt`; no `expireDue`, no write; `shortcut:` comment (D3).
- [ ] 2.4 `booking-queue.controller.ts`: `@Roles('loan_ops', 'loan_ops_supervisor') @Get('booking-reconciliation')` with Swagger decorators so the OpenAPI document carries the DTO; no write handler.

## 3. Booking failed screen (AC-S6C-16)

Folder: `apps/backoffice` (load the `web-conventions` skill and `impeccable` first). Depends on 1.1, 1.4 and 1.5.

- [ ] 3.0 Write `screens.md` for the section before 3.1 (counts line, rows with findings in words, retry-outcome list, Simulated label and basis sentence, three states, phone and desktop layout).
- [ ] 3.1 Failing tests first: `lib/booking-failed/reconciliation-model.test.ts` for the pure functions (finding sentence per code, counts sentence, outcome label, empty detection) and a component test `components/booking-failed/reconciliation-section.test.tsx` with `renderAs` and `mockApi`: figures and differences with links, retry outcomes, "No differences found", the zero case, error with Try again while the queue still shows and the reverse, shown for loan ops and supervisor (AC-S6C-16).
- [ ] 3.2 `lib/booking-failed/reconciliation-model.ts`: the pure functions; no money arithmetic, values shown as the API sends them through the shared formatter in `packages/ui`.
- [ ] 3.3 `components/booking-failed/reconciliation-section.tsx` and its use in `booking-failed-queue.tsx`: JSX only, data from `useBookingReconciliation`, Simulated label, responsive list (no horizontal page scroll), the Booking failed controls untouched, pointer cursor, hover, focus ring and 44 px targets on the rows.
- [ ] 3.4 Layout check at 375, 768, 1280, 1920 and 2560 px against the real API with at least one mismatch and one failed booking seeded (docs/ui-checks/layout-check.md), under the heavy lock, run by hand.

## 4. Docs and checks

Owner: main session, after 2 and 3.

- [ ] 4.1 `docs/assumptions.md`: A-S6C-1 (the definition, from proposal.md), A-S6C-2 (booking case, Booking failed case, the seven checks, outcome mapping), A-S6C-3 (access and placement). `docs/deferrals.md`: comparison against the core, repair actions, scheduled runs and exports, paging and range, other roles. `docs/ROADMAP.md`: LND-BKG-005 Partial to In with what is cut. `docs/STATUS.md`: S6c rows. `docs/architecture.md`: the route, and the line "no reconciliation job or report" corrected. `docs/PLAN.md`: the S6c row. `docs/ai-evidence.md`: lines for the slice. `openspec/specs/*` are updated by the archive step, not by hand.
- [ ] 4.2 Narrow gate: eslint on changed files, typecheck of `packages/core`, `packages/base`, `apps/api` and `apps/backoffice`, only the changed and related tests, one command at a time; canary specs for routes and the BFF allow-list. Confirm AC-S6C-17: the F1, F2, F6 (S3), S3b and s10a acceptance suites and `booking-failure.spec.ts` pass unedited, and that no migration file and no file in `packages/contracts` changed.
- [ ] 4.3 `/spec-review`, a manual run as loan ops and as the supervisor over a failure-after-commit booking, a retry and a seeded mismatch, then `/code-review`.
- [ ] 4.4 Rebase on develop before the PR (`git fetch` then rebase of the branch only, never in a background command). Do not push or merge; agents never approve. Feature cutoff: Monday 30 Nov 6 PM.
