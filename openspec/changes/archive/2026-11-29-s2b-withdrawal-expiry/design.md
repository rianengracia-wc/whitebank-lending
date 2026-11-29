## Context

LND-WF-012: withdrawal, expiry and cancellation with configurable time limits. Today `ApplicationStatus` has 11 values and only Declined and Booked are closed (`CLOSED_STATUSES`, A13). There is no way to stop a case, and `offeredAmount` and `offeredTenorMonths` never lapse. Observed in code:

- `booking.acceptOffer` accepts from Auto-approved or Approved with a strict status check; `prepare`, `approve`, `retry`, `recommend` and the approval service also check status with equality, so a new status is refused by them with 409 for free (`approve` booking checks `Pending booking approval` through `mustBe`).
- The offer is created in two places: `DecisionService.record` (auto-approve, `offeredAmount = app.amount`) and `ApprovalsService.approve` (approved counter-offer or request).
- The rule set (`RuleSetConfig`, JSON in `ruleset_versions`) is pinned to the application and already carries optional settings (`referral`, `authorityLimits`). Seed v2 is the one new applications pin; the seed uses `ON CONFLICT DO NOTHING`, so an existing database keeps its stored v2 until reseeded.
- History is appended in the same transaction through `HISTORY_SERVICE`. `ComplianceService.assertWritable` already answers 409 for a case under Compliance review.
- Visibility: loan ops see `ACCEPTED_OR_LATER` only; the approver sees cases that have a recommendation; the officer sees all.
- No clock abstraction exists; services use `new Date()`.

Constraints: AGENTS.md non-negotiables (no secrets or personal data in logs; config pinned per application; role guards on every route; frontend components only render, data through `lib/queries.ts` and `lib/resources.ts`); F1, F2, F6 behaviour and suites unchanged; staff only, no borrower login.

## Goals / Non-Goals

**Goals:**
- Withdraw and cancel from the listed statuses, loan officer only, reason mandatory, history entry in the same transaction.
- Offer validity from the pinned rule set; expired offers cannot be accepted or booked; expiry visible and audited.
- Terminal statuses block every action, leave the queues and free the duplicate check.
- Minimal case-view screen; every criterion in `docs/acceptance/s2b-withdrawal-expiry.md` has a test.

**Non-Goals:**
- A borrower channel (withdrawing or accepting in a borrower app), notifications, a validity editor, a scheduler or cron, reminders before expiry, time limits on other stages. All named in `docs/deferrals.md`.
- Reopening a closed case (a new application is the way back).
- Changing Declined, Booked or Escalated semantics.

## Decisions

**D1. Statuses and which can be closed.** Add `Withdrawn`, `Cancelled`, `Expired` to `APPLICATION_STATUSES`, extend `CLOSED_STATUSES` with them (this alone frees the duplicate check, which already uses `Not(In(CLOSED_STATUSES))`), and add `WITHDRAWABLE_STATUSES = [Auto-approved, Referred, Recommended, Approved, Escalated, Offer accepted, Pending booking approval]`. Excluded: Submitted (the automatic decision runs after commit and `record` expects Submitted, so closing would race it), Booking failed (the core may hold the account after a lost reply; the retry path owns it, AC-S3-12), Booked, Declined and the terminal ones. A case under Compliance review answers the existing 409 from `assertWritable`. Alternative considered: allow Submitted to free a case stuck by an error between the two steps of `create`; rejected, the race with `record` is worse than the known limit.

**D2. Withdrawn versus Cancelled.** Same rules, two endpoints and two statuses so the history and reports can tell "the borrower stopped" from "the bank stopped". Alternative: one status plus a `kind` field; rejected, the status is what queues, filters and the duplicate check read.

**D3. Endpoints and guard.** `POST /applications/:id/withdraw` and `/cancel`, body `{ reason }`, `@Roles('loan_officer')`, new action `close_case` in `ROLE_ACTIONS` for the loan officer only. `CloseCaseRequest` validates `reason` (trimmed, 1 to 500 characters) through the existing validation pipe so the 422 field error shape matches the other forms. One `closure` module (`packages/base/src/closure`) holds the service and controller, following the layout of `approvals`.

**D4. One transaction per closure, row lock.** Lock the application row (`FOR UPDATE`, as `booking.lock` does), run the expiry sweep for that row first, check `assertWritable`, check the status is withdrawable (409 with the status named otherwise), write `status`, `closed_reason`, `closed_by`, `closed_at`, and append the history entry in the same transaction. Two concurrent closures serialize on the lock; the second sees a terminal status and answers 409 (AC-S2B-08).

**D5. Closure record on the application.** Four nullable columns on `applications`: `offer_expires_at`, `closed_reason`, `closed_by`, `closed_at` (one migration, range 1764007000000-1764007999999, registered in `openspec/slices.json`). `ApplicationDto` gains `closure: { reason, byName, at } | null` and `OfferDto` gains `expiresAt`. An expired case has `closed_by` null and the reason "Offer validity elapsed". Alternative: derive from the history table; rejected, the case view and queues would need a history scan and history notes are redacted for some roles.

**D6. Offer validity lives in the rule set.** `RuleSetConfig.offerValidityDays?: number`; seed v2 gets `7`. `offerExpiry(config, from)` in `packages/core` returns `from + days` (default 7 when absent, so an older stored v2 or v1 keeps working). It is called where the offer is made: `DecisionService.record` for auto-approve and `ApprovalsService.approve` for approval, which then write `offer_expires_at`. Pinned per application through the existing rule-set version link, so P1 holds without new code. Decision replay is unaffected: `decide()` ignores the new key, so F1 and F2 decision records and replays stay identical. Alternative: a tenant setting; rejected, tenant settings are versioned for theming and are not pinned per application.

**D7. Expiry is lazy, applied by a sweep.** `ClosureService.expireDue()` runs one statement: `WITH due AS (SELECT id, status FROM applications WHERE status IN ('Auto-approved','Approved') AND offer_expires_at <= $now FOR UPDATE) UPDATE applications ... SET status='Expired', closed_reason='Offer validity elapsed', closed_at=$now FROM due ... RETURNING`, then appends one history entry per returned row (actor system, action "Offer expired", note with the expiry time and validity days) in the same transaction. Concurrent sweeps serialize on `FOR UPDATE`; the loser re-evaluates the predicate and finds nothing, so a case gets one entry (AC-S2B-18). It is called at the start of: the applications list, get, history, decision reads; the referral, approval and Booking failed queues; `acceptOffer`, `prepare`, `approve`, `retry`, `create` (the duplicate check must not be blocked by a lapsed offer). A GET that writes is accepted for the MVP; a `shortcut:` comment records it. Alternative: a scheduler; rejected, no job runner exists in the MVP and a cron adds a failure mode with no demo value. Alternative: compute "expired" at read without writing; rejected, the status, queues and duplicate check would disagree.

**D8. A clock for the boundary.** A `CLOCK` provider (`{ now(): Date }`, default `new Date()`) in the closure module, used only by the sweep, so a test can set the clock to one millisecond before the expiry (AC-S2B-15). Stamping the offer uses `new Date()` like the surrounding code; tests that need a past expiry write `offer_expires_at` with SQL.

**D9. Accepting an expired offer.** `acceptOffer` runs the sweep before its transaction (so the Expired transition is committed, not rolled back by the 409), then finds status Expired and answers 409 "The offer has expired." Booking cannot start from Auto-approved or Approved because `prepare` needs Offer accepted; the sweep in `prepare` and `approve` keeps the answer and the status honest (AC-S2B-16). An offer accepted in time never expires: Offer accepted and later statuses are outside the sweep predicate (AC-S2B-19).

**D10. Visibility and queues.** No change to `canSee`: loan ops lose sight of a terminal case because it is no longer `ACCEPTED_OR_LATER` (403 on open, absent from the list); the approver keeps read access to a closed case that has a recommendation, but the approval queue already filters on status and drops it; the Booking failed queue filters on status. The referral queue filters on Referred. Only a test is added per queue (AC-S2B-10).

**D11. Screen.** `case-actions.tsx` already shows one primary action by `nextAction`; withdraw and cancel are secondary actions, so a sibling component `case-closure.tsx` renders two buttons only when `can(role, 'close_case')` and `isWithdrawable(status)` (pure functions in `lib/case-model.ts`), each opening the existing `ConfirmDialog` with a reason textarea whose validation is a pure function in `lib/closure-form.ts` (same pattern as `recommendation-form.ts`). The mutation goes through `useCaseClosure` in `lib/queries.ts` and `resources.ts`; no `fetch` in components. `status.ts` gets labels and tones for the three statuses; the case view header shows the closure reason, who and when, or "Offer expired"; the offer card shows `expiresAt` through the tenant formatter (`useFormat`). The history panel needs no change beyond the new action labels in `history-model.ts`.

**D12. Labels.** Offer acceptance stays "simulated" (A9). The closure and expiry entries are bank-side rules, not an external simulated service, so they carry `simulated: false`; the decision and acceptance entries keep their labels. Reasons are stored as typed and never logged (the request logger already omits bodies; a test asserts the reason is not in the log line).

## Risks / Trade-offs

- A GET writes (the sweep) → documented `shortcut:`, idempotent by D7, cheap (indexed predicate; add a partial index on `offer_expires_at` where status is Auto-approved or Approved in the same migration).
- No scheduler, so an expired case flips only when someone reads or acts → every path that lists or acts runs the sweep; reports computed from SQL (S10a funnel) may count an expired-but-unswept case until the next read. Worth adding: a sweep call in the report service, listed under "worth adding", not built.
- Existing databases keep a stored v2 without `offerValidityDays` and existing offers have `offer_expires_at` null (never expire) → the default of 7 days covers new offers; old offers are left alone (documented in A55); a reseed gives the seeded number.
- `CLOSED_STATUSES` is also used by the duplicate check only (grep: `applications.service.ts`, `status.ts`, `roles.spec.ts`); adding values is safe, `roles.spec.ts` is updated.
- A closure on Pending booking approval leaves a `booking_requests` row in `pending`. It is never read again because the case is terminal; left as is, noted in A53.

## Migration Plan

One additive migration (four nullable columns on `applications`, one partial index); no data rewrite, no new tables. Rollback: drop the columns and index; the three statuses need no schema change (the status column is text). Seed v2 gains `offerValidityDays: 7` (fresh databases only, as in S3b). Register the migration range in `openspec/slices.json`.

## Existing tests affected

- `packages/core/src/shared/roles.spec.ts` (role action matrix gains `close_case`; closed statuses list).
- `apps/backoffice/lib/status.test.ts` and `lib/case-model.test.ts` (status labels and tones).
- `packages/base/src/schema.spec.ts` (asserts the seeded v2 config exactly; gains `offerValidityDays`) and `apps/api/src/openapi.spec.ts` (two new routes).
- F1, F2 and F6 acceptance suites: expected to pass unchanged; they are the regression gate (AC-S2B-23). The sweep runs inside them and must find nothing to do because their offers are fresh.

## Open Questions

None blocking. Assumptions recorded as A52 to A58 in `docs/assumptions.md`; the owner may change the withdrawable list or the 7-day default without touching the structure.
