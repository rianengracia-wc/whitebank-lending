## Context

Read for this design (each by opening the file or grepping its text, none from memory):

- `packages/core/src/shared/dto.ts`: `ApplicationDto` has `amount`, `tenorMonths` (the request, "never changes") and `offer: OfferDto | null` (`amount`, `tenorMonths`, `annualRate`, `expiresAt`). `QueueRowDto`, `BookingFailedRowDto` and `ComplianceRowDto` have `amount` and `tenorMonths` and no `offer`.
- `packages/base/src/applications/applications.service.ts` (~line 318): `offer` is built from `offeredAmount` and `offeredTenorMonths`, and is `null` in `NO_OFFER_STATUSES` (`Referred`, `Recommended`, `Escalated`, line 56). `GET /applications` returns `ApplicationDto` for every row, so the list carries the offer.
- `packages/base/src/approvals/approvals.service.ts` line 62: approval writes `offeredAmount` and `offeredTenorMonths` from the decided terms; `decision.service.ts` line 229 writes the request as the offer on an auto-approval.
- `packages/base/src/booking/booking.service.ts` (~lines 273 to 289): the Booking failed queue SELECTs `offered_amount` and `offered_tenor_months` into `amount` and `tenorMonths`, so that API row already carries the terms in force. `compliance.service.ts` (~line 66) selects `a.amount`, `a.tenor_months`; an escalated case has no offer. `referral.service.ts` (~lines 100 to 119) rows carry the request plus the recommendation's terms.
- `apps/backoffice/lib/shared/case-model.ts`: `loanTerms(app)` already returns the offer's terms else the request's, and `headline` and the confirmation `Summary` (`components/shared/case-actions.tsx`) use it.
- `lib/shared/case-model.ts` `nextAction(app, can_)` has one caller, `components/shared/case-actions.tsx` line 42 (`(a) => can(user.role, a)`); the booking queue and the case page both render `CaseActions`.
- `packages/core/src/shared/roles.ts` lines 50 to 58 and `roles.spec.ts` line 88: the supervisor holds `prepare_booking` (comment: "so maker-checker can be shown with one user (assumption A27)"). Callers that prepare as Ella: `booking.acceptance.spec.ts` line 103, `counter-offer.acceptance.spec.ts` line 68, `offer-booking.spec.ts` line 60, `booking.spec.ts` line 102 (read); `booking-failure.spec.ts` line 245 sets the preparer by SQL.

### Inventory: every screen that shows an application's amount or tenor

| Screen / row component | Field it reads | Terms in force today? | Action |
|---|---|---|---|
| `applications/applications-list.tsx` (loan officer and every case role) | `a.amount`, `a.tenorMonths` of `ApplicationDto` (the request) | No: the bug | use `loanTerms` |
| `booking/booking-queue.tsx` (loan ops, supervisor; three groups, same `ApplicationDto`) | `a.amount`, `a.tenorMonths` (the request) | No: the bug | use `loanTerms` |
| `case/case-view.tsx` headline | `headline(app)` over `loanTerms` | Yes | none |
| `case/offer-card.tsx` | `a.offer ?? request`, shows both when they differ | Yes (by design it shows both) | none |
| `shared/case-actions.tsx` `Summary` (Accept, Prepare, Approve dialogs) | `loanTerms(a)` | Yes | none: this is the function the rows join |
| `case/booking-failed-panel.tsx` (retry dialog) | `application.offer?.amount ?? application.amount` (a second copy of the rule) | Yes, but duplicated | use `loanTerms` so the rule has one home |
| `booking-failed/booking-failed-queue.tsx` | `BookingFailedRowDto.amount` (API sends `offered_amount`) | Yes, on the API side | none; test it with the fixture |
| `booking-failed/reconciliation-section.tsx` | `findingSentence(f, money)` over the report's own expected and actual values | Not an application row; shows the offered amount versus the loan | none |
| `approvals/approval-queue.tsx` | `recommendedTerms(row)` (the counter-offer of the recommendation, else the row's request), with the request beside it | Yes: queue rows are Recommended, Escalated or Approved; the offer of an Approved row is the decided terms (approvals.service line 62) | none |
| `referrals/referral-queue.tsx` | `r.amount`, `r.tenorMonths` (request) | Yes: Referred cases have no offer | none |
| `compliance/compliance-queue.tsx` | `r.amount`, `r.tenorMonths` (request) | Yes: an escalated case has no offer | none |
| `case/approval-review.tsx`, `case/referral-review.tsx` | the request beside the recommendation, by design | Yes (they compare) | none |
| `collections/*` | overdue amount, outstanding balance, promise amounts of the collections feed | Not application terms | none |
| `demo/demo-screen.tsx` | the booked loan's own `tenorMonths` and amounts from the core | The loan itself | none |
| `reports/*` | no application amount or tenor (grep of `components/reports` found no `amount` or `tenor` of an application) | n/a | none |
| `case/history-panel.tsx`, `lib/case/history-model.ts` | the amounts the history entries recorded when the action happened | Yes (a record, not a current figure) | none |

## Goals / Non-Goals

**Goals:** every row that shows an application's terms shows the terms in force, from one function; the supervisor cannot prepare a booking nobody else can approve; no DTO or route change.

**Non-Goals:** showing the request beside the offer on the list rows (the case page and the approver queue already do; a row stays one line), changing any API response other than the supervisor losing one action, a second supervisor in the seed, a new role, a configurable maker-checker, a rows-per-page or layout change.

## Decisions

1. **No API or DTO change.** `GET /applications` already carries `offer`, and the queue endpoints whose rows lack it list only cases that have no offer yet (Referred, Compliance) or already carry the decided terms (approval, Booking failed). The brief's question, "if a list endpoint does not carry the offered terms, say so", is answered: every list that can hold an offered case carries the terms in force. AC-S15A-07 guards this with a read-only test so a later change cannot silently drop it. Existing acceptance suites stay unedited.
2. **One function: the existing `loanTerms`.** It already is "the offer once there is one, else the request" and the dialogs use it, so the two rows and the Booking failed panel call it instead of a new function. Rows format with `fmt.money(terms.amount)` and `${terms.tenorMonths} months`. Considered and dropped: a new `termsLine(app, money)` that also formats; the screens word tenor differently (`over 36 months`, `36 months, opened ...`), so a shared string would force one wording on all.
3. **Not shown on the row: the request.** A row that showed PHP 120,000.00 with "requested 200,000.00" would be noisier on a phone and is not asked for. The case page keeps the comparison (offer card).
4. **Fix the role, not the button (changed after the first `proposal-verifier` REJECT).** Hiding Prepare booking in the console only would break ADR-003 R4 ("every hidden action is also denied by the API and has an unauthorized test") and leave a direct API prepare by the supervisor possible, which still dead-ends with one supervisor. `prepare_booking` is removed from `loan_ops_supervisor` in `roles.ts` and the `@Roles('loan_ops', 'loan_ops_supervisor')` decorator of `POST /applications/:id/booking` (`booking.controller.ts` lines 17 to 21) becomes `@Roles('loan_ops')`: `RolesGuard` (`packages/core/src/guards.ts` line 46) reads that decorator, not `ROLE_ACTIONS`, and `BookingService.prepare` has no `can` check, so `roles.ts` alone would leave the API open. The existing guard then answers 403, and R4 holds with no exception. The two `@Roles('loan_ops', 'loan_ops_supervisor')` routes in `booking-queue.controller.ts` (Booking failed queue, reconciliation report) are reads the supervisor keeps (A41, A-S6C-3) and do not change. The console needs no hiding code: `nextAction` and `CaseActions` already follow `can(role, action)`, so the supervisor's Prepare button disappears by itself; tests pin it (AC-S15A-13, 14). Assumption A8 ("prepared by loan ops, approved by the loan ops supervisor, never the same user") already describes this; A27 (the supervisor may also prepare, for testing) is superseded by A-S15A-1. The PRD names no supervisor role (A7) and LND-WF-005 says only "maker-checker on configured actions", so the change stays inside the PRD; its text was not readable here, so A-S15A-1 is marked product-owner confirmation pending.
5. **MODIFIED blocks.** loan-booking: "Loan ops prepares a booking..." (loan ops only, new scenario AC-S15A-11), "The supervisor approves a booking, never its preparer" and "Maker-checker still holds after a failure" (their same-user scenarios named Ella as the preparer). access-control: "Role permissions are enforced on the server" (its sentence "loan ops and the supervisor prepare bookings"). staff-workspace: "Booking screens support maker and checker". Each is restated whole.
6. **The same-user refusal stays tested, by a stored preparer.** The booking service still refuses an approver who is the stored preparer. Since the supervisor cannot prepare through the API, the tests reach the check the way `booking-failure.spec.ts` line 245 already does: Marco prepares, then `UPDATE booking_requests SET prepared_by = <Ella> WHERE application_id = ...`, then Ella approves and is refused. No source of the service changes.
7. **No migration, no new dependency, no seed.** The seeded users and roles are unchanged (the seeded roles map comes from `roles.ts`; no seeder writes role actions: grep `seed` in `packages/base` for `prepare_booking` in the first task).

## Existing tests

- **Edited, exactly six (assertion lines unchanged except the two permission tables):** `packages/core/src/shared/roles.spec.ts` line 88 (the supervisor expectation drops `prepare_booking`; a line asserting its absence is added); `apps/api/src/acceptance/s8b-independent/demo.s8b.spec.ts` line 179 (AC-S8B-18, the exact `ROLE_ACTIONS` table: `loan_ops_supervisor` drops `prepare_booking`, the title says "except the supervisor loses prepare_booking (S15a)"); `apps/api/src/acceptance/booking.acceptance.spec.ts` line 101 (AC-F1-21 same user: `prepare(ctx, id, 'ella')` becomes Marco prepares plus the stored-preparer update); `apps/api/src/booking/booking.spec.ts` line 102 (AC-F1-21: `prepare(id, ella)`); `apps/api/src/acceptance/f2/counter-offer.acceptance.spec.ts` line 68 (AC-F2-20); `apps/api/src/approvals/offer-booking.spec.ts` line 60 (AC-F2-20 maker-checker). `booking-failure.spec.ts` line 241 (AC-S3-22) already sets `prepared_by` by SQL and does not change. Task 1.0 greps every other `prepare(` call with `'ella'` or the supervisor token and lists any not found here before tests are written; a hit not named above is added to this list first.
- **New:** `lib/shared/case-model.test.ts` gains cases; new files `applications-list.test.tsx`, `booking-queue.test.tsx`, `booking-failed-queue.test.tsx`, `apps/api/src/acceptance/s15a/list-offer.acceptance.spec.ts` and `prepare-roles.acceptance.spec.ts`; `ui-screens.test.tsx` and `booking-failed-screens.test.tsx` gain tests only.
- **Must stay green and unedited:** every other API acceptance suite, `booking-paging.test.tsx` (marco prepares), `approval-paging`, `referral-paging`, `compliance-paging`, the F1 journey (Marco prepares, Ella approves), `consent.spec.ts` (it lists `prepare_booking` as a consent-blocked action, not a role grant).
- **Canary:** `roles.spec.ts` is the role canary; it is touched here on purpose.
- **Check when tasks run:** the existing fixture `application()` in `test-support.tsx` has `offer: null`, so existing rows do not change text.

## Risks / Trade-offs

- An Expired, Withdrawn or Cancelled case keeps its offer columns; its row shows the offered terms. That is the terms it was last in force with and matches the case page headline. Noted, not changed.
- A case sent back to Referred by an income mismatch keeps auto-offer columns, but the API nulls `offer` there, so its row shows the request (AC-S15A-06).
- If a second supervisor role or a configurable maker-checker (S9 rest) is added later, A-S15A-1 is revisited with it.

## Found while building (recorded after the plan was approved)

- `apps/backoffice/lib/shared/nav.ts` showed the Booking queue only to a role that holds `prepare_booking`, and `app/booking/page.tsx` guarded the route with `requireAction('prepare_booking')`. Removing the action from the supervisor would have hidden the queue from Ella and refused her the page (her home). The nav entry now needs `prepare_booking` or `approve_booking`, and the page guard is `view_accepted_applications` (held by exactly loan ops and the supervisor). The existing `ui-session.test.tsx` "supervisor sees the queue" caught it; it stays unedited and green. Found by the console tests, not by the plan's greps.
- Real-API walkthrough (own API and console, ports 3410 and 3411, own database): Joel's counter-offer case shows PHP 120,000.00 over 36 months in the applications list (paolo), in Waiting for approval and Booked (marco and ella), and in the Approve dialog (ella); Ella has no Prepare booking button and her `/booking` loads; Marco has no Approve button; a direct API prepare by Ella answers 403 "Your role is not allowed to perform this action." A Ready-to-prepare row for a counter-offer case was not walked (the seed has one Joel and a second application for him is refused as a duplicate); the component test AC-S15A-03 covers it.
