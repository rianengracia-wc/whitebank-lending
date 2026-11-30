## Why

Two console faults found in a walkthrough of the counter-offer case (Joel: requested PHP 200,000.00 over 36 months, offered PHP 120,000.00 over 36 months). Specs read: counter-offer (AC-F2-12: the offer is kept beside the request), loan-booking ("Loan ops or the supervisor SHALL be able to prepare a booking", AC-F1-21 maker-checker, API) and staff-workspace ("Booking screens support maker and checker", "The offer screen shows the counter-offer"). Related PRD IDs: LND-WF-009 (offer), LND-WF-005 (maker-checker), LND-BKG-001.

1. After the counter-offer, the applications list and the booking queue still show the REQUESTED amount and tenor while the confirmation dialogs show the offered ones. Each row reads `a.amount` and `a.tenorMonths` of the application, which never change; the dialog reads `loanTerms(app)`. A loan officer or loan ops user sees PHP 200,000.00 on the row and PHP 120,000.00 in the dialog for the same case.
2. Assumption A27 lets the loan ops supervisor (Ella) prepare a booking so the maker-checker refusal can be tested with one user (AC-F1-21). The seed has one supervisor and loan ops (Marco) cannot approve, so a booking Ella prepares can never be approved: the console offers a dead end.

## What Changes

- Every row that shows an application's amount and tenor takes them from the one pure function `loanTerms` in `lib/shared/case-model.ts` (the terms in force: the offer once there is one, else the request), the function the dialogs already use. The applications list row and the booking queue row switch to it; the Booking failed panel's own `offer ?? request` expression is replaced by it. The inventory of every screen is in design.md.
- The console no longer offers Prepare booking to the loan ops supervisor: a new pure `consoleCan(role)` in `lib/shared/case-model.ts` is `can` minus that one pair, and `CaseActions` passes it to `nextAction`. The API permission and every API test are unchanged.
- Docs: assumption A-S15A-1 (A27 points to it), demo script, STATUS, PLAN, architecture, ai-evidence.

No API, contract, DTO or migration change: `GET /applications` already carries `offer` (design.md, decision 1).

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `staff-workspace`: two ADDED requirements (the lists show the terms in force; the console does not offer Prepare booking to the supervisor). "Booking screens support maker and checker" is not contradicted: its scenario names Marco preparing and Ella approving, and the API still lets the supervisor prepare (design.md, decision 4). Its sentence "let loan ops or the supervisor prepare a booking" describes the API permission; the new requirement narrows the console and a MODIFIED block is therefore also given for it.

## Impact

- `apps/backoffice`: `lib/shared/case-model.ts`, `components/applications/applications-list.tsx`, `components/booking/booking-queue.tsx`, `components/case/booking-failed-panel.tsx`, `components/shared/case-actions.tsx`; new and added tests.
- `apps/api`: one NEW acceptance spec file (contract guard, no source change).
- docs: `docs/acceptance/s15a-booking-ui-fixes.md`, `docs/assumptions.md`, `docs/demo-script.md`, `docs/STATUS.md`, `docs/PLAN.md`, `docs/architecture.md`, `docs/ai-evidence.md`.
- Not touched: AGENTS.md, `docs/adr/`, `openspec/config.yaml`, `packages/*`, `roles.spec.ts`.
