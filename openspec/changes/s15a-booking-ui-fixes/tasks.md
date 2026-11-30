## 1. Failing tests first (own commit, before the code they cover; AGENTS.md rule 11)

- [ ] 1.1 `lib/shared/case-model.test.ts`: `loanTerms` for the counter-offer fixture, a request with no offer, an offer whose tenor differs; `consoleCan` for every role and the one hidden pair; `nextAction` over `consoleCan` (Prepare for loan ops, null for the supervisor and every other role, Approve for the supervisor) (AC-S15A-01, 10, 11)
- [ ] 1.2 New `components/applications/applications-list.test.tsx`: the counter-offer fixture in Offer accepted, Pending booking approval and Booked shows PHP 120,000.00 and 36 months and never PHP 200,000.00; a Referred row and an offer-less row show the request; the Accept offer dialog text equals the row text (AC-S15A-02, 04, 06)
- [ ] 1.3 New `components/booking/booking-queue.test.tsx`: three groups for `renderAs('loan_ops')` and `renderAs('loan_ops_supervisor')` with the counter-offer fixture and a different-tenor fixture; the Prepare and Approve dialog text equals the row text; the supervisor's Ready row has no button and its Waiting row has Approve booking; loan ops has Prepare and no Approve (AC-S15A-03, 04, 13)
- [ ] 1.4 `components/case/ui-screens.test.tsx` (added tests only): the case page at Offer accepted as `loan_ops_supervisor` has no Prepare booking button and as `loan_ops` has one; Pending booking approval as the supervisor still shows Approve booking (AC-S15A-12)
- [ ] 1.5 New `components/booking-failed/booking-failed-queue.test.tsx` and an added case in `components/case/booking-failed-screens.test.tsx`: the row and the retry confirmation show PHP 120,000.00 over 36 months for the fixture (AC-S15A-05)
- [ ] 1.6 New `apps/api/src/acceptance/s15a/list-offer.acceptance.spec.ts`: `GET /applications` carries `offer` for the counter-offer case in Offer accepted, Pending booking approval and Booked and `offer: null` in Referred, Recommended and Escalated; read-only, uses the existing acceptance support and the rule-set test helper (AC-S15A-07)
- [ ] 1.7 Run the new tests; they fail for the right reason (rows show 200,000.00; the supervisor sees Prepare). Commit them alone

## 2. Implementation (`apps/backoffice`, no API change)

- [ ] 2.1 `lib/shared/case-model.ts`: add `consoleCan(role)`; leave `loanTerms` and `nextAction` as they are (AC-S15A-10, 11)
- [ ] 2.2 `components/shared/case-actions.tsx`: `nextAction(application, consoleCan(user.role))` (AC-S15A-11 to 13)
- [ ] 2.3 `components/applications/applications-list.tsx` and `components/booking/booking-queue.tsx`: read `loanTerms(a)` once per row; `fmt.money(terms.amount)` and `terms.tenorMonths` (AC-S15A-02 to 04, 08)
- [ ] 2.4 `components/case/booking-failed-panel.tsx`: replace `offer?.amount ?? amount` and the tenor twin with `loanTerms(application)` (AC-S15A-05)
- [ ] 2.5 `grep -rn "offer?\.\|offer ??" apps/backoffice/components` shows no second copy of the rule; `grep` for `parseFloat|Number(` on the changed files shows none on an amount (AC-S15A-05, 08)
- [ ] 2.6 Whole backoffice suite, lint and typecheck green; the new API spec green; `git diff --name-status` shows no modified existing test file (AC-S15A-14, 25)

## 3. Real-API walkthrough and layout (own API and console on free ports; own database)

- [ ] 3.1 Make the counter-offer case as paolo, rina and marco, then walk paolo (applications list, Accept dialog), marco (booking queue, three groups, Prepare dialog) and ella (queue, no Prepare on the Ready row, Approve dialog); the booked loan matches PHP 120,000.00 over 36 months (AC-S15A-21)
- [ ] 3.2 Direct API call: Ella prepares a booking and Ella's approval is refused 403 (AC-S15A-22)
- [ ] 3.3 `docs/ui-checks/layout-check.md` on `/booking` and `/applications` with the counter-offer case present, at 375, 768, 1280, 1920 and 2560 px; no failures (AC-S15A-20)

## 4. Docs (last, after merging origin/develop)

- [ ] 4.1 Merge `origin/develop` into the branch; re-run the whole suite
- [ ] 4.2 `docs/assumptions.md`: new row A-S15A-1 (the console hides Prepare booking from the supervisor; the API keeps A27) and a pointer added to A27's row (AC-S15A-23)
- [ ] 4.3 `docs/demo-script.md`: Marco prepares and Ella approves; the maker-checker refusal is shown by API call or test (AC-S15A-23)
- [ ] 4.4 `docs/STATUS.md` rows and counts (the acceptance-count table gains the s15a file), `docs/PLAN.md` row, `docs/architecture.md` section "Built in S15a", `docs/ai-evidence.md` rows (AC-S15A-24)
- [ ] 4.5 `git diff --name-only origin/develop` lists none of AGENTS.md, `docs/adr/`, `openspec/config.yaml`; do not push (AC-S15A-24)
