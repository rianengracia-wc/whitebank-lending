## 1. Contracts and shared types (first, serial)

- [x] 1.1 `packages/contracts`: add `OcrResult` (extends `Simulated`, `documentType: 'proof_of_income'`, `statedMonthlyIncome: string | null`), `OcrPort`, `OCR_PORT`, `parseOcrResult` (rejects a malformed reply) in `index.ts`/`validators.ts`; add `ocr` to `PortName` in `errors.ts`; extend `validators.spec.ts`.
- [x] 1.2 `packages/core/src/shared`: add `ocr` to `SIMULATOR_NAMES` and `MODES_FOR` (off, outage, timeout, malformed); add `RF_INCOME_MISMATCH` (staff and borrower text) to `SYSTEM_REASON_CODES`; add `IncomeCheckDto` and the outcome list, optional `incomeCheck` on `DocumentVersionDto`, optional `raisedTriggers` on `DecisionDto`.
- [x] 1.3 Pure rules with unit tests in `packages/base/src/income-verification/rules/`: `parseIncomeLine(text)` (comma, 0/1/2 decimals, first line wins, `abc` and missing give null) and `compareIncome(stated, declared)` with decimal arithmetic (10% boundary both sides, declared 0).

## 2. Data

- [x] 2.1 `packages/base/src/migrations/1764009000000_income_checks.ts` (own range 1764009000000-1764009999999 only): table `income_checks` (unique `version_id`), `forbid_change()` trigger, `down` drops it; register it where the other migrations are listed.
- [x] 2.2 `IncomeCheckEntity` in `entities.ts`. No seed data and no seeder (design 12).

## 3. API implementation

- [x] 3.1 Simulated adapter `simulators/ocr.adapter.ts` (reads the `ocr` switch through `misbehave`; the marker line; never logs bytes or figures); provide `OCR_PORT` in the simulators module.
- [x] 3.2 `packages/base/src/income-verification/` module: handler registered on `DocumentStoredHooks` in `onModuleInit` (proof of income only; storage read, OCR through `IntegrationService.call` outside a transaction, `PortUnavailableError` becomes `unavailable`; then one transaction with the application row lock, `ON CONFLICT (version_id) DO NOTHING` insert, history entry, conditional `Auto-approved` to `Referred` update on a mismatch); export `raisedTriggersFor(manager, applicationIds)`; wire the module in `apps/api/src/app.module.ts`.
- [x] 3.3 Read side: `DocumentsService.view` adds `incomeCheck` to proof of income versions (one query); `DecisionService.getDto` adds `raisedTriggers` only when non-empty; `ReferralService.rows` falls back to `RF_INCOME_MISMATCH` for `primaryTrigger`. Nothing logs a figure or content.
- [x] 3.4 Widen `setSwitch` and `resetSwitches` in `apps/api/src/test-utils.ts` to `ocr`.

## 4. Tests (each Scenario of the delta specs)

- [x] 4.1 Run the S5a acceptance suites and `switches.spec.ts`/dev specs unedited; list every assertion the new check invalidates (history entry on a stored proof of income, `incomeCheck` field, a fifth switch) and change only those, naming each in the PR description.
- [x] 4.2 AC-S5B-01, 02, 07: a proof of income is read and shows the check with `simulated: true` and the usual 201 shape; valid ID, bank statement and other with an income line create no check; no line and `MONTHLY-INCOME: abc` give "not read", unchanged status, and verify/reject still work.
- [x] 4.3 AC-S5B-03: declared 90,000.00 with 99,000.00, 81,000.00 (match) and 99,000.01, 80,999.99 (mismatch); unit boundary tests from 1.3.
- [x] 4.4 AC-S5B-04: Maria Auto-approved plus 120,000.00 becomes Referred with one history entry (Auto-approved to Referred, system, simulated), primary trigger RF_INCOME_MISMATCH with staff text, listed in the officer's queue and not in the approver or loan ops lists; then the officer recommends and the case is Recommended.
- [x] 4.5 AC-S5B-05: Joel Referred plus a mismatch keeps the status, lists RF_THIN_FILE, RF_AMOUNT_ABOVE_LIMIT, RF_INCOME_MISMATCH with RF_THIN_FILE primary; the decision record rows are byte-identical before and after and `replay` still has `matchesStored: true`.
- [x] 4.6 AC-S5B-06: a mismatch on Recommended, Approved, Escalated, Offer accepted, Pending booking approval and Booking failed cases leaves the status, writes one entry, shows the flag, and the next allowed approval or booking step still succeeds.
- [x] 4.7 AC-S5B-08: `ocr` at outage, timeout and malformed gives 201, the version stored, 3 attempts for outage and timeout and 1 for malformed, check "unavailable", no trigger; only the demo operator in demo mode sets it, `GET /dev/simulators` lists `ocr` with the other four unchanged; adapter conformance test for the OCR port.
- [x] 4.8 AC-S5B-09: two versions keep their own checks, the latest is current, a later matching version leaves the case Referred with RF_INCOME_MISMATCH still listed.
- [x] 4.9 AC-S5B-10: two parallel mismatching uploads on an Auto-approved case end with two checks, a Referred case and exactly one Auto-approved to Referred entry (run it repeatedly).
- [x] 4.10 AC-S5B-11: PUT, PATCH, DELETE on a check path are refused; direct UPDATE and DELETE on `income_checks` are rejected by the database; the decision record is untouched.
- [x] 4.11 AC-S5B-12: documents view with a check for the officer, approver before and after recommendation, loan ops before and after Offer accepted, Compliance, demo operator and an unknown case; the S5a route list test is unchanged and passes.
- [x] 4.12 AC-S5B-13, 14, 15: four checks give four `income_check_*` entries by system with `{documentType, version}` only and no figure, file name or content; `simulated: true` in the API; request logs hold neither the figure nor the content.
- [x] 4.13 AC-S5A-18 and AC-S5A-20 as modified: the version record has no extracted field after a read; verify then reject on an Auto-approved case leaves the status.
- [x] 4.14 AC-S5B-16: run the F1, F2, F6 (compliance) and S3 acceptance suites unedited, then the api and base suites; canary specs once (migration added); record counts in the PR description.

## 5. Staff screens (apps/backoffice; load the `web-conventions` skill first)

- [x] 5.1 `lib/documents-model.ts`: pure `incomeCheckView(check)` (labels Matches, Income mismatch, Could not be read, OCR unavailable; signed difference; "Simulated"; current marker) with unit tests; `lib/history-model.ts` sentences for the four actions; `lib/referral-model.ts` label and sentence for `RF_INCOME_MISMATCH`; tests.
- [x] 5.2 `components/documents-panel.tsx`: income check block under the proof of income version; no fetch in the component.
- [x] 5.3 `components/case-view.tsx`: list `raisedTriggers` after the reason codes ("Raised from a document check") and keep the primary trigger line.
- [x] 5.4 UI tests for AC-S5B-17: mismatch block (120,000.00, 90,000.00, +30,000.00, chip, "Simulated"), not read and unavailable wording, case view raised trigger, queue label; layout check at 375 px and 1280 px with no horizontal scroll.
- [x] 5.5 Check in `components/case-view.tsx`, `components/offer-card.tsx` and `lib/referral-model.ts` how the case view treats `offeredAmount` on a Referred case that was Auto-approved (design risk) and fix in the model that shows it only if a stale offer is shown; add a test either way.

## 6. Docs (same PR)

- [x] 6.1 `docs/ROADMAP.md`: LND-DOC-002 row Partial (S5a-style note: proof of income only); the LND-WF-006 row (remove "Rest: S5 (OCR, S5b)"); LND-DEC-006 note for the income-mismatch trigger; S5 row; `docs/STATUS.md` rows for S5b; `docs/deferrals.md`: remove "OCR with mismatch flags", add the whole cuts (ID and bank statement extraction, F3 assisted application and officer confirmation, configurable tolerance, seeded Liza persona); `docs/assumptions.md`: A-S5B-1 to 3; `docs/architecture.md`: OCR port, hook handler, derived trigger.
- [x] 6.2 `docs/acceptance/s5b-ocr-mismatch.md` stays the criteria source; update it only if a criterion changes during apply, and say so in the change.
- [ ] 6.3 Retro lines (proposals only, no edits to AGENTS.md, docs/adr, skills or agent files) in the change folder's `ship-state.md` at ship time.
