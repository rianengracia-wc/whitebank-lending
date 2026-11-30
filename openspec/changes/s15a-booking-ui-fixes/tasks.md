## 1. Failing tests first (own commit, before the code they cover; AGENTS.md rule 11)

- [x] 1.0 Grep every `prepare(` call and every prepared-by setup that uses `'ella'` or the supervisor token across `apps/api`, `packages/base`, `packages/core` and `scripts/`; list any not already named in design.md "Existing tests" and add it there before editing (AC-S15A-12, 25)
- [x] 1.1 `lib/shared/case-model.test.ts`: `loanTerms` for the counter-offer fixture, a request with no offer, an offer whose tenor differs; `nextAction` (Prepare for loan ops, null for the supervisor and every other role, Approve for the supervisor) (AC-S15A-01, 13)
- [x] 1.2 New `components/applications/applications-list.test.tsx`: the counter-offer fixture in Offer accepted, Pending booking approval and Booked shows PHP 120,000.00 and 36 months and never PHP 200,000.00; a Referred row and an offer-less row show the request; the Accept offer dialog text equals the row text (AC-S15A-02, 04, 06)
- [x] 1.3 New `components/booking/booking-queue.test.tsx`: three groups for `renderAs('loan_ops')` and `renderAs('loan_ops_supervisor')` with the counter-offer fixture and a different-tenor fixture; the Prepare and Approve dialog text equals the row text; the supervisor's Ready row has no button and its Waiting row has Approve booking; loan ops has Prepare and no Approve (AC-S15A-03, 04, 14)
- [x] 1.4 `components/case/ui-screens.test.tsx` (added tests only): the case page at Offer accepted as `loan_ops_supervisor` has no Prepare booking button and as `loan_ops` has one; Pending booking approval as the supervisor still shows Approve booking (AC-S15A-14)
- [x] 1.5 New `components/booking-failed/booking-failed-queue.test.tsx` and an added case in `components/case/booking-failed-screens.test.tsx`: the row and the retry confirmation show PHP 120,000.00 over 36 months for the fixture (AC-S15A-05)
- [x] 1.6 `packages/core/src/shared/roles.spec.ts` line 88 and `apps/api/src/acceptance/s8b-independent/demo.s8b.spec.ts` line 179 (AC-S8B-18 table): the supervisor expectation drops `prepare_booking`; roles.spec adds a line asserting its absence; loan ops keeps it (AC-S15A-10)
- [x] 1.7 New `apps/api/src/acceptance/s15a/prepare-roles.acceptance.spec.ts`: the supervisor's prepare is 403 problem+json with status, booking requests and history unchanged; no token 401; loan ops prepares the same application 201 (AC-S15A-11)
- [x] 1.8 New `apps/api/src/acceptance/s15a/list-offer.acceptance.spec.ts`: `GET /applications` carries `offer` for the counter-offer case in Offer accepted, Pending booking approval and Booked and `offer: null` in Referred, Recommended and Escalated; read-only (AC-S15A-07)
- [x] 1.9 Setup-only edits to the four API specs named in design.md "Existing tests" (Marco prepares, then `UPDATE booking_requests SET prepared_by = <Ella>`, then Ella's approval); every assertion line stays as it is (AC-S15A-12)
- [x] 1.10 Run the new and changed tests; each fails for the right reason (rows show 200,000.00; the supervisor still prepares: 201 where 403 is expected; roles.spec fails). The setup-only edits stay green. Commit them alone

## 2. Implementation

- [x] 2.1 `packages/core/src/shared/roles.ts`: remove `prepare_booking` from `loan_ops_supervisor`; `packages/base/src/booking/booking.controller.ts`: `@Roles('loan_ops')` on `POST booking` (the two queue routes in `booking-queue.controller.ts` keep both roles); rebuild `packages/base`; replace the comment about A27 with one that says loan ops prepares and the supervisor approves (A8, A-S15A-1) (AC-S15A-10, 11)
- [x] 2.2 `components/applications/applications-list.tsx` and `components/booking/booking-queue.tsx`: read `loanTerms(a)` once per row; `fmt.money(terms.amount)` and `terms.tenorMonths` (AC-S15A-02 to 04, 08)
- [x] 2.3 `components/case/booking-failed-panel.tsx`: replace `offer?.amount ?? amount` and the tenor twin with `loanTerms(application)` (AC-S15A-05)
- [x] 2.4 `grep -rn "offer?\.\|offer ??" apps/backoffice/components` shows no second copy of the rule; `grep` for `parseFloat|Number(` on the changed files shows none on an amount; `grep -rn "prepare_booking"` finds no place that grants it to the supervisor, and `grep -rn "@Roles" packages/base/src/booking` shows prepare as loan ops only (AC-S15A-05, 08, 10)
- [x] 2.5 Narrow gate: eslint on changed files, typecheck of `packages/core`, `apps/api`, `apps/backoffice`, the changed and related tests, the new API specs on a database of its own (`whitebank_test_s15a`); `git diff --name-status` shows only the six edited test files named in design.md (AC-S15A-12, 15, 25)

## 3. Real-API walkthrough and layout (own API and console on free ports; own database)

- [ ] 3.1 Layout check on `/applications` and `/booking` before editing (baseline, older failures fixed first), then after the last code change (AC-S15A-20)
- [ ] 3.2 Make the counter-offer case as paolo, rina and marco, then walk paolo (applications list, Accept dialog), marco (booking queue, three groups, Prepare dialog) and ella (queue, no Prepare on the Ready row, Approve dialog); the booked loan matches PHP 120,000.00 over 36 months (AC-S15A-21)
- [ ] 3.3 Direct API call: Ella prepares a booking and is refused 403 (AC-S15A-22)
- [ ] 3.4 Layout check on `/booking` and `/applications` at 375, 768, 1280, 1920 and 2560 px with the counter-offer case present; no failures (AC-S15A-20)

## 4. Docs (last, after merging origin/develop)

- [ ] 4.1 Merge `origin/develop` into the branch; re-run the narrow gate
- [ ] 4.2 `docs/assumptions.md`: mark A27 "Superseded by A-S15A-1"; add A-S15A-1 (the supervisor cannot prepare a booking; loan ops prepares and the supervisor approves, as A8; the maker-checker refusal is tested by a stored preparer; the PRD names no supervisor role; product-owner confirmation pending) and A-S15A-2 (a list row shows the terms in force, the offer once there is one, with no request beside it; the case page shows both); A8 unchanged (AC-S15A-23)
- [ ] 4.3 `packages/base/src/booking/README.md` line 22, `apps/backoffice/README.md` role table (ella approves, does not prepare), `docs/demo-script.md` (Marco prepares, Ella approves; the refusal is shown by an API test) (AC-S15A-23)
- [ ] 4.4 `docs/STATUS.md` rows and counts (the acceptance table gains the s15a file), `docs/PLAN.md` row, `docs/architecture.md` section "Built in S15a", `docs/ai-evidence.md` rows including the first REJECT and its fix (AC-S15A-24)
- [ ] 4.5 `git diff --name-only origin/develop` lists none of AGENTS.md, `docs/adr/`, `openspec/config.yaml`; do not push (AC-S15A-24)
