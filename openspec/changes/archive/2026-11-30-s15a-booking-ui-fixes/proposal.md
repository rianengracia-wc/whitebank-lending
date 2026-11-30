## Why

Two faults found in a walkthrough of the counter-offer case (Joel: requested PHP 200,000.00 over 36 months, offered PHP 120,000.00 over 36 months). Specs read: counter-offer (AC-F2-12), loan-booking (prepare requirement, AC-F1-21 maker-checker, AC-S3-22), access-control ("loan ops and the supervisor prepare bookings"), staff-workspace ("Booking screens support maker and checker"), ADR-003 R4. PRD IDs: LND-WF-009 (offer), LND-WF-005 (maker-checker on configured actions), LND-BKG-001.

1. **Counter-offer amount.** After the counter-offer, the applications list and the booking queue show the REQUESTED amount and tenor while the confirmation dialogs show the offered ones. Each row reads `a.amount` and `a.tenorMonths`, which never change; the dialog reads `loanTerms(app)`.
2. **Supervisor dead end.** Assumption A27 lets the loan ops supervisor prepare a booking, only so the same-user refusal could be tested with one user. A booking the supervisor prepares can then be approved by nobody: loan ops cannot approve, and a bank with one supervisor has no other checker. Hiding the button in the console was rejected by `proposal-verifier` (it breaks ADR-003 R4: a hidden action must also be denied by the API) and would not fix a direct API call anyway. The cause is the role design, so the role is changed: loan ops prepares, the supervisor approves, as assumption A8 already says. The PRD names no supervisor role and does not say who prepares (docs/ROADMAP.md LND-WF-005 "maker-checker on configured actions"); the PRD text itself was not readable in this checkout, so the new assumption is marked product-owner confirmation pending.

## What Changes

- **Console rows:** every row that shows an application's amount and tenor takes them from the one pure function `loanTerms` in `lib/shared/case-model.ts` (the offer once there is one, else the request), the function the dialogs already use. The applications list row and the booking queue row switch to it; the Booking failed panel's own `offer ?? request` expression is replaced by it. Inventory in design.md.
- **API permission (BREAKING for the role, not for any route):** `prepare_booking` is removed from `loan_ops_supervisor` in `packages/core/src/shared/roles.ts` (what `can` and the console read), and the `@Roles` decorator of `POST /applications/:id/booking` in `packages/base/src/booking/booking.controller.ts` becomes `@Roles('loan_ops')` (what `RolesGuard` enforces; it does not read `ROLE_ACTIONS`). The supervisor's prepare is then refused 403; loan ops keeps it. The two queue routes in `booking-queue.controller.ts` keep both roles. The booking service's same-user check stays as a backstop. The console needs no hiding code: it already shows an action only when `can(role, action)` holds, so the supervisor stops seeing Prepare booking by itself.
- **Maker-checker tests:** the same-user refusal (AC-F1-21, AC-S3-22, AC-F2-20) can no longer be set up by Ella preparing through the API. Four existing API tests keep every assertion and change only their setup: Marco prepares, then `booking_requests.prepared_by` is set to Ella by SQL, then Ella's approval is refused (the setup `booking-failure.spec.ts` already uses). `roles.spec.ts` and the exact permission table of `s8b-independent/demo.s8b.spec.ts` (AC-S8B-18) change one expectation each (design.md, "Existing tests").
- Docs: assumption A27 superseded by A-S15A-1, specs MODIFIED, READMEs, demo script, STATUS, PLAN, architecture, ai-evidence.

No DTO, route, migration or seed change: `GET /applications` already carries `offer` (design.md, decision 1).

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `loan-booking`: MODIFIED "Loan ops prepares a booking for an accepted application" (loan ops only; the supervisor is refused 403, new scenario AC-S15A-11), "The supervisor approves a booking, never its preparer" and "Maker-checker still holds after a failure" (the same-user scenarios no longer have the supervisor prepare).
- `access-control`: MODIFIED "Role permissions are enforced on the server" (only loan ops prepares) and "The Compliance and demo operator roles exist and are narrow" (scenario AC-S8B-18: the supervisor loses one action).
- `staff-workspace`: MODIFIED "Booking screens support maker and checker" (loan ops prepares) and "API errors are shown as readable messages" (AC-F1-30 GIVEN uses a stored preparer); ADDED "Every list row shows the terms in force".

## Impact

- `packages/core`: `roles.ts` (one action removed from one role, comment updated), `roles.spec.ts` (one expectation). `packages/base`: `booking/booking.controller.ts` (one `@Roles` decorator).
- `apps/api`: tests only: setup of four existing specs, one new acceptance spec file. No source change besides `roles.ts`.
- `apps/backoffice`: `lib/shared/case-model.ts` (tests only for `nextAction`), `components/applications/applications-list.tsx`, `components/booking/booking-queue.tsx`, `components/case/booking-failed-panel.tsx`; new and added tests; `README.md` role table.
- `packages/base/src/booking/README.md`, docs (`acceptance`, `assumptions`, `demo-script`, `STATUS`, `PLAN`, `architecture`, `ai-evidence`).
- Not touched: AGENTS.md, `docs/adr/`, `openspec/config.yaml`, the booking service code, seeders.
