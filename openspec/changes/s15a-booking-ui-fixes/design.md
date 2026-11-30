## Context

Read for this design (each by opening the file or grepping its text, none from memory):

- `packages/core/src/shared/dto.ts`: `ApplicationDto` has `amount`, `tenorMonths` (the request, "never changes") and `offer: OfferDto | null` (`amount`, `tenorMonths`, `annualRate`, `expiresAt`). `QueueRowDto`, `BookingFailedRowDto` and `ComplianceRowDto` have `amount` and `tenorMonths` and no `offer`.
- `packages/base/src/applications/applications.service.ts` (~line 318): `offer` is built from `offeredAmount` and `offeredTenorMonths`, and is `null` in `NO_OFFER_STATUSES` (`Referred`, `Recommended`, `Escalated`, line 56). `GET /applications` returns `ApplicationDto` for every row, so the list carries the offer.
- `packages/base/src/approvals/approvals.service.ts` line 62: approval writes `offeredAmount` and `offeredTenorMonths` from the decided terms; `decision.service.ts` line 229 writes the request as the offer on an auto-approval.
- `packages/base/src/booking/booking.service.ts` (~lines 273 to 289): the Booking failed queue SELECTs `offered_amount` and `offered_tenor_months` into `amount` and `tenorMonths`, so that API row already carries the terms in force. `compliance.service.ts` (~line 66) selects `a.amount`, `a.tenor_months`; an escalated case has no offer. `referral.service.ts` (~lines 100 to 119) rows carry the request plus the recommendation's terms.
- `apps/backoffice/lib/shared/case-model.ts`: `loanTerms(app)` already returns the offer's terms else the request's, and `headline` and the confirmation `Summary` (`components/shared/case-actions.tsx`) use it.
- `lib/shared/case-model.ts` `nextAction(app, can_)` has one caller, `components/shared/case-actions.tsx` line 42 (`(a) => can(user.role, a)`); the booking queue and the case page both render `CaseActions`.
- `packages/core/src/shared/roles.ts` line 58 and `roles.spec.ts` line 88: the supervisor holds `prepare_booking`; `docs/assumptions.md` A27 explains why.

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

**Goals:** every row that shows an application's terms shows the terms in force, from one function; the supervisor has no dead-end button in the console; no API change.

**Non-Goals:** showing the request beside the offer on the list rows (the case page and the approver queue already do; a row stays one line), changing any API response, removing the supervisor's API permission, a second supervisor in the seed, a new role, a rows-per-page or layout change.

## Decisions

1. **No API or DTO change.** `GET /applications` already carries `offer`, and the queue endpoints whose rows lack it list only cases that have no offer yet (Referred, Compliance) or already carry the decided terms (approval, Booking failed). The brief's question, "if a list endpoint does not carry the offered terms, say so", is answered: every list that can hold an offered case carries the terms in force. AC-S15A-07 guards this with a read-only test so a later change cannot silently drop it. Existing acceptance suites stay unedited.
2. **One function: the existing `loanTerms`.** It already is "the offer once there is one, else the request" and the dialogs use it, so the two rows and the Booking failed panel call it instead of a new function. Rows format with `fmt.money(terms.amount)` and `${terms.tenorMonths} months`. Considered and dropped: a new `termsLine(app, money)` that also formats; the screens word tenor differently (`over 36 months`, `36 months, opened ...`), so a shared string would force one wording on all.
3. **Not shown on the row: the request.** A row that showed PHP 120,000.00 with "requested 200,000.00" would be noisier on a phone and is not asked for. The case page keeps the comparison (offer card).
4. **Console-only hiding through `consoleCan(role)`.** `export const consoleCan = (role: Role) => (a: Action) => can(role, a) && !(role === 'loan_ops_supervisor' && a === 'prepare_booking')`, in `lib/shared/case-model.ts`, used by `CaseActions` for `nextAction`. `nextAction` keeps its signature, so no existing call or test changes. The hidden pair lives in one line, so a second supervisor later removes it in one place. `can` itself is not touched, because `roles.spec.ts` and the API use it.
5. **MODIFIED, not only ADDED, for "Booking screens support maker and checker".** Its first sentence ("loan ops or the supervisor prepare a booking") would contradict the new requirement for the console; the whole requirement is restated with its scenario unchanged. Existing tests it affects: none asserts the supervisor sees Prepare. Read: `ui-screens.test.tsx` (lines 205, 272, 295) and `booking-paging.test.tsx` (line 70) click Prepare as `loan_ops`; the supervisor tests there click Approve; `case-model.test.ts` calls `nextAction` for the supervisor only on Pending booking approval and Booked. So no existing console test is edited; the final report says so.
6. **AC-F1-21 stays testable.** It is an API test (supervisor prepares, same user approves, 403). The demo shows the refusal by an API call, not a button (A-S15A-1).
7. **No migration, no new dependency, no parallel waves.** The code change is five small files; waves.md (from `/plan-change`) will be serial: tests first, then code.

## Existing tests

- Edited: none expected. New: `lib/shared/case-model.test.ts` gains cases; new files `applications-list.test.tsx`, `booking-queue.test.tsx`, `booking-failed-queue.test.tsx` and the API spec `acceptance/s15a/list-offer.acceptance.spec.ts`; `ui-screens.test.tsx` and `booking-failed-screens.test.tsx` gain tests only.
- Must stay green and unedited: `roles.spec.ts`, every API acceptance suite including AC-F1-21 and AC-S3-22, `booking-paging.test.tsx` (marco prepares), `approval-paging`, `referral-paging`, `compliance-paging`.
- Check when tasks run: the existing fixture `application()` in `test-support.tsx` has `offer: null`, so existing rows do not change text.

## Risks / Trade-offs

- An Expired, Withdrawn or Cancelled case keeps its offer columns; its row shows the offered terms. That is the terms it was last in force with and matches the case page headline. Noted, not changed.
- A case sent back to Referred by an income mismatch keeps auto-offer columns, but the API nulls `offer` there, so its row shows the request (AC-S15A-06).
- If a second supervisor is seeded later, `consoleCan` can drop the exception and A-S15A-1 be retired together.
