## Why

A case that nobody can close stays open for ever: it blocks a new application for the same applicant and product (A13), sits in queues, and an offer that was made weeks ago can still be accepted and booked. LND-WF-012 asks for withdrawal, cancellation and expiry with configurable time limits. Today there is no way to stop a case that is not Declined or Booked, and an offer never lapses. S2b closes that gap for staff, with backend rules first and a minimal case-view screen.

## What Changes

- Three new terminal statuses: **Withdrawn** (the borrower asked to stop), **Cancelled** (the bank stopped it) and **Expired** (the offer lapsed). They are closed for the duplicate-open-application check and accept no further action.
- Two new loan-officer-only actions, `POST /applications/:id/withdraw` and `POST /applications/:id/cancel`, each with a required reason (who, when, why in the case history). They work from Auto-approved, Referred, Recommended, Approved, Escalated, Offer accepted and Pending booking approval; every other status, and any case escalated to Compliance, answers 409.
- Offer validity: the rule set carries `offerValidityDays` (seeded at 7, pinned with the rule-set version like every other setting). An offer gets an expiry time when it is made (auto-approval or approval). An unaccepted offer at or after that time can no longer be accepted or booked; the case becomes Expired with a system history entry. Expiry is applied when a case is read or acted on (no scheduler, A56).
- One migration adds four nullable columns to `applications` (`offer_expires_at`, `closed_reason`, `closed_by`, `closed_at`) and a partial index.
- Case view (backoffice): a Withdraw and a Cancel action behind a confirmation that asks for a reason, labels and tones for the three statuses, the closure reason and the offer expiry time.
- Whole requirement, nothing half-built. What stays out is named in `docs/deferrals.md` (borrower-initiated withdrawal, expiry notifications, an editor for the validity setting).

PRD: LND-WF-012 (withdrawal, expiry, cancellation, configurable time limits), LND-WF-011 (history), LND-INT-007 (duplicate check), LND-WF-005 (no action on a closed case), LND-PC-006 (config version pinned, P1). No ticket key (AGENTS.md: none in this project). F1, F2 and F6 behaviour and their acceptance suites are unchanged.

## Capabilities

### New Capabilities
- `case-closure`: withdrawing and cancelling a case, offer validity and expiry, the terminal statuses and what they block.

### Modified Capabilities
- `application-intake`: "A duplicate open application is rejected" (MODIFIED): open now excludes Withdrawn, Cancelled and Expired as well as Declined and Booked.
- `access-control`: "Case visibility follows the role" (MODIFIED): a Withdrawn, Cancelled or Expired case is no longer visible to loan ops and the supervisor; the approver keeps read access to one that has a recommendation.
- `staff-workspace`: "Case view explains the case in plain words" (MODIFIED, status list and offer expiry) and "Consequential actions ask for confirmation" (MODIFIED, adds withdraw and cancel); one ADDED requirement for the closure screen.

## Impact

- `packages/core`: `status.ts` (three statuses, `CLOSED_STATUSES`, withdrawable list), `roles.ts` (action `close_case` for the loan officer), `ruleset.ts` (`offerValidityDays?`), DTOs (`CloseCaseRequest`, `offer.expiresAt`, closure on `ApplicationDto`).
- `packages/base`: new `closure` module (service, controller) with the expiry sweep; `decisioning` and `approvals` stamp `offer_expires_at`; `booking.acceptOffer` and the applications reads call the sweep; `entities.ts`; `seed-data.ts` (v2 gets `offerValidityDays: 7`); one migration in the range 1764007000000-1764007999999 (registered in `openspec/slices.json`).
- `apps/api`: module wiring and OpenAPI; acceptance suite `apps/api/src/acceptance/s2b/`.
- `apps/backoffice`: `case-actions` (or a sibling component), `lib/status.ts`, `lib/case-model.ts`, `lib/queries.ts`, `lib/resources.ts`, `history-panel`.
- Docs in the same PR: `docs/assumptions.md` (A52 to A58), `docs/deferrals.md`, `docs/STATUS.md`, `docs/ROADMAP.md` (LND-WF-012 to In), `docs/PLAN.md` (S2b row), `docs/architecture.md` (statuses, sweep), `docs/ai-evidence.md`.
- Not touched: `AGENTS.md`, `docs/adr/`, `openspec/config.yaml`, agent files, no new top-level app, no borrower login.
