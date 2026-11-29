## 1. Contracts first (packages/core)

- [x] 1.1 `shared/status.ts`: add Withdrawn, Cancelled, Expired to `APPLICATION_STATUSES`; extend `CLOSED_STATUSES`; add `WITHDRAWABLE_STATUSES`, `TERMINAL_STATUSES` and `isWithdrawable()`.
- [x] 1.2 `shared/roles.ts`: add action `close_case` for `loan_officer` only; update `roles.spec.ts` (matrix and closed statuses).
- [x] 1.3 `shared/ruleset.ts`: add `offerValidityDays?: number`; add `offerExpiry(config, from)` (default 7 days) with a unit test for the default, the explicit value and the exact millisecond sum.
- [x] 1.4 `dto/requests.ts` and `shared/dto.ts`: `CloseCaseRequest` (`reason`, trimmed, 1 to 500, 422 on field "reason"); `OfferDto.expiresAt`; `ApplicationDto.closure` (`reason`, `byName`, `at`) or null. Request validation tests (blank, spaces, 501, missing).

## 2. Data (packages/base)

- [x] 2.1 Migration `1764007000000_case_closure.ts`: `applications.offer_expires_at`, `closed_reason`, `closed_by`, `closed_at` (all nullable) and a partial index on `offer_expires_at` for Auto-approved and Approved; register the range 1764007000000-1764007999999 in `openspec/slices.json`; `entities.ts` columns.
- [x] 2.2 `seed-data.ts`: `RULESET_V2.offerValidityDays = 7`; update the exact-config assertion in `schema.spec.ts`.

## 3. Rules and API

- [x] 3.1 New `closure` module: `CLOCK` provider, `ClosureService.expireDue()` (single CTE statement, one system history entry per row, `simulated: false`) with a `shortcut:` comment for the lazy sweep.
- [x] 3.2 `ClosureService.close(kind, id, reason, user)`: lock row, sweep, `assertWritable`, withdrawable check (409 naming the status), write status and closure columns, append history with the reason, all in one transaction; controller `POST /applications/:id/withdraw` and `/cancel` with `@Roles('loan_officer')`; wire the module in `app.module.ts`; OpenAPI entries.
- [x] 3.3 Stamp `offer_expires_at` in `DecisionService.record` (auto-approve) and `ApprovalsService.approve` (approval), using the pinned rule set and `offerExpiry`.
- [x] 3.4 Call `expireDue()` at the start of: applications `list`, `get`, `getHistory`, `getDecision`, `create`; the referral, approval and Booking failed queues; booking `acceptOffer`, `prepare`, `approve`, `retry`. `acceptOffer` sweeps before its transaction and answers 409 "The offer has expired." for Expired.
- [x] 3.4a `applications.service.ts` `load()`: fill `offer.expiresAt` and `closure` (name of the closing user); no change to `canSee`.

## 4. Backoffice (apps/backoffice)

- [x] 4.1 `lib/status.ts` labels and tones for the three statuses; `lib/history-model.ts` labels for "Withdrawn", "Cancelled" and "Offer expired"; update their tests.
- [x] 4.2 `lib/case-model.ts`: pure `closureActions(application, can)`; `lib/closure-form.ts`: reason validation (pure, tested); `lib/resources.ts` and `lib/queries.ts`: `useCaseClosure` mutation that refreshes the case, list and queues.
- [x] 4.3 `components/case-closure.tsx`: Withdraw and Cancel buttons behind `ConfirmDialog` with a reason field, readable API error, labelled and keyboard reachable; render it in `case-view.tsx`; show closure reason, who and when, "Offer expired", and the offer expiry time through `useFormat` in `offer-card.tsx` and the case header.

## 5. Tests (one per scenario, named with the AC id)

- [x] 5.1 `apps/api/src/acceptance/s2b/` with a support file: AC-S2B-01 to 05 (withdraw, cancel, every withdrawable status, 409 on each non-withdrawable status including Compliance-escalated and Submitted, reason 422 cases).
- [x] 5.2 AC-S2B-06 (all other roles 403, no token 401), AC-S2B-07 (history entry content; a forced history failure leaves the case unchanged), AC-S2B-08 (concurrent closures, one entry).
- [x] 5.3 AC-S2B-09 (every action 409 on Withdrawn, Cancelled, Expired; cancel during Pending booking approval then approve booking, no loan, schedule or disbursement), AC-S2B-10 (queues and loan ops visibility), AC-S2B-11 (duplicate check after each terminal status; Escalated still blocks), AC-S2B-12 (closed case readable, Compliance rules unchanged).
- [x] 5.4 AC-S2B-13 and 14 (expiry stamped for auto-approve and approval; pinned validity across a newer rule set; missing setting gives 7 days).
- [x] 5.5 AC-S2B-15 to 19 with a fake `CLOCK` (accept at T minus 1 ms works, at T is refused and Expired; prepare and approve refused; reads show Expired; one system entry after three reads; accepted and offer-less cases never expire; a concurrent double sweep writes one entry).
- [x] 5.6 Backoffice tests: AC-S2B-20 (actions by role and status, blank reason sends nothing, readable refusal), AC-S2B-21 (labels, reason, expiry shown, history entries), AC-S2B-22 (375 px and 1280 px, no horizontal scroll).
- [x] 5.7 Update affected existing tests (`roles.spec.ts`, `status.test.ts`, `case-model.test.ts`, `schema.spec.ts`, `openapi.spec.ts`); confirm the reason is not written to the request log.
- [x] 5.8 AC-S2B-23: run the F1, F2 and S3 acceptance suites unchanged; they must pass with no edit to their files.

## 6. Docs (same PR)

- [x] 6.1 `docs/assumptions.md` A52 to A58 (already drafted at proposal time; adjust if the build changes them), `docs/architecture.md` (statuses, the lazy sweep, the new columns), `docs/STATUS.md` (S2b rows), `docs/ROADMAP.md` (LND-WF-012 to In), `docs/PLAN.md` (S2b row), `docs/ai-evidence.md` line, `docs/deferrals.md` check.
- [ ] 6.2 Run `/spec-review`, a manual test on the real API and staff console (withdraw, cancel, an expired offer), `/code-review`; rebase on `develop` before the PR; do not push.
