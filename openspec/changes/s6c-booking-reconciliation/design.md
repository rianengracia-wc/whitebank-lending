## Context

Observed in the code (files opened, not recalled):

- `packages/base/src/booking/booking.service.ts`: `bookOnCore` writes `booking_requests` (`status` pending, failed or approved; `attempts`; `last_failure_reason`; `loan_account_number`), sets the application to Booked or Booking failed, and appends case-history entries `Booking failed` (once, on the first failure only: `if (!retrying)`), `Booking attempt failed`, `Booking retried` and `approve_booking`. `bookingFailedQueue()` is a raw SQL read; `loanDto()` reads `sim_loan_accounts`, `sim_schedule_rows` and `sim_disbursements` by raw SQL. The queue calls `expiry.expireDue()`, which writes; the report must not.
- `packages/base/src/entities.ts`: `ApplicationEntity` (`offered_amount`, `offered_tenor_months` null until approval; the request `amount` and `tenor_months` never change), `BookingRequestEntity`, `DecisionRecordEntity` (`outcome` is `auto_approve`, `refer` or `decline`; `inputs.application.amount` and `tenorMonths` per `DecisionInputs` in `packages/core/src/shared/decision.ts`), `ApprovalEntity` (`outcome` approved, declined or escalated, `amount`), `CaseHistoryEntity` (`action`, `application_id`, append-only), `SimLoanAccountEntity` (`principal`, `tenor_months`, `total_paid`, one per application by the unique constraint of migration `1764000001000`), `SimScheduleRowEntity`, `SimDisbursementEntity` (one per application, same constraint).
- `packages/base/src/simulators/adapters.ts:97`: with `failure_after_commit` the core adapter writes through `this.dataSource`, not the caller's manager, so the account commits while the booking transaction ends Booking failed. That is the real disagreement the report must show (`apps/api/src/booking/booking-failure.spec.ts`, test "AC-S3-12 a failure after commit finds the existing account on retry", reads the same state).
- `packages/base/src/booking/booking-queue.controller.ts`: `@Controller('queues')`, `@Roles('loan_ops', 'loan_ops_supervisor') @Get('booking-failed')`. `packages/core/src/shared/roles.ts`: `view_booking_failed_queue` belongs to `loan_ops` and `loan_ops_supervisor` only; `view_reports` to the supervisor only (A47, A41).
- `apps/api/src/openapi.spec.ts` lists routes twice (a path-and-method list and a tuple list, `GET /queues/booking-failed` in both); this is the one exact-list canary (AGENTS.md).
- `apps/backoffice`: `components/booking-failed/booking-failed-queue.tsx` renders the queue from `useBookingFailedQueue` in `lib/queries.ts`; `lib/booking-failed/booking-failed-model.ts` holds its pure functions; the BFF allow-list is one regex in `app/api/bff/[...path]/route.ts` (it has `queues/(referral|approval|booking-failed|compliance)`); `apps/backoffice/server.test.ts` has allow-list cases for `queues/booking-failed`; `components/case/booking-failed-screens.test.tsx` mocks only `GET /queues/booking-failed` and, in the queue error test, uses `screen.getByRole('alert')` (line 55 for the retry alert, line 44 sets the queue to fail). `mockApi` in `test-support.tsx` answers 404 for any route not given, and has no shared default list.

Specs relied on: `loan-booking` (exception queue, retry, schedule, idempotency, simulated labels), `staff-workspace` (Booking failed queue), `access-control`, `external-ports` (the core is simulated, ADR-002), `case-history`. Verified in task 1.0: `approvals.service.ts` sets `offered_amount` and `offered_tenor_months` on approval to the counter-offer terms when the recommendation is a counter-offer and to the request otherwise, and inserts the `approvals` row with that same `amount` (outcome `approved`); `decision.service.ts` sets them to the request on auto-approval. The `DECISION_MISMATCH` refer rule therefore only needs an approved approval to exist, and does not compare amounts.

## Goals / Non-Goals

**Goals:** a correct, read-only consistency check over our own records that finds the real disagreements the booking code can produce, in plain words, for loan ops and the supervisor, on a screen they already use.

**Non-Goals:** comparing against the core (the port has no list or read method, not extended), repair actions, scheduled runs, exports, history of reports, any change to booking or retry.

## Decisions

### D1. The report is a consistency check of our own records (A-S6C-1)
The PRD gives one line. The only honest report over a simulated core with no read method is a check of the records we hold. Extending `CorePort` with a list method would also have to change the simulator, its failure switches and the real-adapter contract (ADR-002), which the request rules out. Alternative rejected: a "counts" card like the prototype's ("Bookings sent to core", "Accounts confirmed by core", "Duplicates detected: 0"): the numbers would come from our own tables anyway and tell the reader nothing about agreement. The report and the screen say what it compares and that it is simulated.

### D2. Seven checks, each a code, each from a field read
`BOOKED_NO_ACCOUNT`, `ACCOUNT_BEFORE_BOOKED`, `TERMS_MISMATCH`, `SCHEDULE_MISMATCH`, `DISBURSEMENT_MISMATCH`, `BOOKING_REQUEST_MISMATCH`, `DECISION_MISMATCH`, exactly as defined in the acceptance file. Terms are compared with the offered amount and tenor, never the request, so a counter-offer is consistent (AC-F2-19). The schedule check uses the aggregates of `sim_schedule_rows` per account (row count, sum of `instalment`, sum of `principal`, `balance` of the highest `number`) and compares as strings through decimal.js, so a centavo is caught and nothing is rounded. The decision check reads the newest decision record per application (the approvals service reads the newest, `order by createdAt DESC`). The check codes and the DTO live in `packages/core/src/shared` so the screen and the API share them.

### D3. One service, bulk reads, no writes
A new `BookingReconciliationService` in `packages/base/src/booking` (provider added to `BookingModule` with an exact edit; the file `booking.service.ts` is not touched, which keeps booking and retry byte-identical). It runs a fixed number of read queries over the booking cases (applications; booking requests; accounts; schedule aggregates; disbursements; newest decision record; approved approvals; failed-booking history), joins them in memory by application id, and applies the checks in a pure function exported for unit tests (`checkCase(row) -> Finding[]`). It does not call `expiry.expireDue()` and uses no transaction that writes (AC-S6C-12). `shortcut:` comment: no tenant predicate (one tenant, A14, as the queue), no paging, no read model; the simulated data is small.

### D4. The route sits next to the queue and reuses its guard
`GET /queues/booking-reconciliation` on the existing `BookingQueueController` with `@Roles('loan_ops', 'loan_ops_supervisor')`, which is how the neighbouring route is guarded (the roles guard reads `@Roles`; `view_booking_failed_queue` is the same two roles in `ROLE_ACTIONS`). No new action, so `ROLE_ACTIONS`, `roles.spec.ts` and the nav stay as they are, and `view_reports` (supervisor only, A47) is not widened. Alternative rejected: `/reports/booking-reconciliation` guarded for loan ops too: it would make Reports reachable to a role the nav hides it from, or put two access rules in one controller whose tests assert supervisor-only.

### D5. Failed-booking summary comes from the case history and the booking request
The cohort is applications with a `Booking failed` history entry (written once per failing booking, never changes, append-only), so a case that failed and was then booked by a retry is still found. Attempts and last failure reason come from `booking_requests`; the outcome comes from the status. The summary counts `failed`, `stillFailed`, `bookedAfterRetry`. It does not read the notes of history entries (they hold the idempotency key; the report must not carry it, AC-S6C-13).

### D6. Money and counts
Amounts are strings with 2 digits (decimal.js `toFixed(2)`); sums use decimal.js; no `number` arithmetic on money (AGENTS.md, ADR-001). Counts are integers.

### D7. The screen is a section of the Booking failed page
`BookingFailedQueue` gains a `<ReconciliationSection />` below the list, a new component in `components/booking-failed/`; `lib/booking-failed/reconciliation-model.ts` holds the pure functions (finding text, counts sentence, outcome label, empty detection); `lib/resources.ts` and `lib/queries.ts` get `bookingReconciliation()` and `useBookingReconciliation()`; the BFF regex gains `booking-reconciliation` in the same task as the screen, with a case in `server.test.ts`. No fetch in components. Each section has its own state, so one failure never hides the other (AC-S6C-16). Rows open the case with `?from=booking-failed`, as the queue rows do.

### D8. A second request on an existing page must not break existing tests
`booking-failed-screens.test.tsx` mocks only the queue and counts alerts, and `mockApi` answers 404 for an unmocked route, which would add a second alert. The route goes into a `mockApi` default (an empty report) in `test-support.tsx`, overridden by any test that sets it, in the same task as the screen (AGENTS.md, "A new request on an existing page"). The tests of the new section set it explicitly, including a failing reply.

### D10. The applicant name is in the report (changed after the UI critique)
The first design kept names out (AC-S6C-13) so the report was ids and findings only. The critique at the UI gate found a case cannot be recognised by an 8-character id next to a queue that names the applicant (P1). The Booking failed queue already shows the name to the same two roles, so the report carries `applicantName` on each case and each failed-booking row and nothing more personal: no key, note or user name. AC-S6C-13, the loan-booking scenario, A-S6C-3 and the tests were changed together.

### D9. The existing queue requirement is restated, and ADR-006 was reviewed
The requirement "The Booking failed exception queue is for loan ops and the supervisor" ends with "Partial: no reconciliation report", which this slice makes false; it is restated whole as a MODIFIED requirement with the annotation replaced by a pointer to the new route, behaviour and scenarios (AC-S3-23) unchanged, so the tests that carry AC-S3-23 are not affected. ADR-006 lists "a reconciliation report is built" under "Reconsider if". It was read: the report is read-only and changes neither the failure handling, the bounded retry nor idempotency, so the decision stands. The trigger is met by this slice, so the user is told at the PR draft and decides whether the ADR gets a note; this change does not edit `docs/adr`.

## Risks / Trade-offs

- A check can be wrong about what is "consistent". Mitigation: each check is one rule in a pure function with a unit test of both sides, and the definitions are in the acceptance file and A-S6C-2.
- The `failure_after_commit` finding is correct only because the simulator commits the account on its own connection. A real core would too; if the adapter changed to share the transaction, the finding would no longer appear and AC-S6C-03 would need to change with it.
- The report is a full read of the booking cases every time. Fine for the simulated data; noted with a `shortcut:` comment.
- With one tenant and no paging the list is unbounded in principle; deferred, named in `docs/deferrals.md`.

## Migration Plan

None. No migration, no seed, no new role or action, no config. Rollback is removing the route and the section.

## Open Questions

None blocking. Product owner may later want the report for the supervisor on Reports as well; a deferral, not a blocker.
