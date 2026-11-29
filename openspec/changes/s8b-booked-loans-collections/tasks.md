## 1. Baseline, interfaces and failing tests first

- [x] 1.1 Read before code: the borrower-name path (`applications` to `applicants` to `sim_customers`), `collections.service.ts` load and detail, `DevController`, and run the tests that list routes, tables, seeds, adapters or the demo operator's reach (`apps/api/src/openapi.spec.ts`, `schema.spec`, `seed.spec`, `adapters.spec`, S8a acceptance); note which assert exact lists; apply design D8. Create the database `whitebank_test_s8b` and use it for every test run.
- [x] 1.2 `packages/contracts`: `DelinquentLoan` gains optional `applicationId` and `missedInstallments` (`{number, dueDate, amount}`); conformance case for a booked loan in the feed port suite (AC-S8B-01).
- [x] 1.3 `packages/core`: DTOs (case, queue row, booked loan list item, mark request and result), problem code `INSTALLMENT_ALREADY_MISSED`, field names for the mark; mark input validation as a pure function (AC-S8B-12).
- [x] 1.4 Write the failing API acceptance tests in `apps/api/src/acceptance/s8b-independent/` for AC-S8B-01 to 15, 17, 18 and the unit tests for the mark validation and the figures function (tasks 3.x and 4.x make them pass; the tests are written first and seen failing).

## 2. Data

- [x] 2.1 Migration `1764010000000_booked_loans_collections`: `sim_missed_installments` with primary key (account, installment) and the `forbid_change()` trigger; `collection_cases.application_id` and `missed_installments`; additive, working `down`; `schema.spec` updated for the new table and columns (AC-S8B-14, 19).
- [x] 2.2 No seeder (design D7); a `seed.spec` assertion that no installment is marked missed and no booked case exists on a fresh seed (AC-S8B-19).

## 3. Rules and service

- [x] 3.1 `simulators/booked-loans.ts`: pure `bookedLoanFigures(schedule, missed, asOf)` (overdue, outstanding, days past due) with decimal.js; unit tests for one and two missed installments, installment 1, the last installment's different amount, and the bucket edges 30/31, 60/61, 90/91 through the load (AC-S8B-02, 03).
- [x] 3.2 `BookedLoansService` (simulators module): `list()` and `markMissed(account, body)` in one transaction (404, 422, 409 via `ON CONFLICT DO NOTHING`, `installment_missed` history entry when a case exists, `simulated: true`, no logging of names) (AC-S8B-09, 10, 12, 13, 15, 17).
- [x] 3.3 `SimulatedDelinquencyFeed`: add the booked source query and map to `DelinquentLoan`, behind the same failure switch (AC-S8B-01, 06).
- [x] 3.4 `CollectionsService`: load writes `application_id` and `missed_installments`, `opened` history detail gains source, application and installments; queue and detail return source, application id and missed installments (AC-S8B-01, 04, 05, 07, 08, 09).
- [x] 3.5 New `BookedLoansController` in `DevModule` (`GET /dev/booked-loans`, `POST /dev/booked-loans/{accountNumber}/missed-installments`), each with `@Roles('demo_operator')` and the demo-mode check as in `DevController`; wiring only in `apps/api` (AC-S8B-11).

## 4. API acceptance tests (apps/api/src/acceptance/s8b-independent/, each named with its AC id)

- [x] 4.1 AC-S8B-01, 02, 04: Maria booked through the F1 helper and marked missed; two missed installments with float-breaking amounts; seeded loans unchanged and listed together; an unmarked booked loan has no case.
- [x] 4.2 AC-S8B-03, 05, 06: ageing across 30/31, 60/61, 90/91 with the clock pinned and contacts kept; double and concurrent loads, a second mark refreshing the same case; outage and malformed switch change nothing and the next load works.
- [x] 4.3 AC-S8B-07, 08, 09: link, source and installments on queue and case; Jun gets 403 on the application; history entries in order and append-only.
- [x] 4.4 AC-S8B-10, 11, 12, 13, 14, 15: mark, every other role 403 and no token 401, demo mode off 403, every invalid input and the duplicate, concurrent double mark, no edit or delete route and the database refuses both, F1 rows unchanged (compare before and after), simulated label.
- [x] 4.5 AC-S8B-17, 18: log capture without borrower name; role action lists equal the baseline; add the two routes to `ROUTES` and `S3_ROUTES` in `apps/api/src/openapi.spec.ts` with the reason (design D8); AC-S8B-19 through `seed.spec`.
- [ ] 4.6 Run the F1, F2, S3, S3b and S8a acceptance suites and confirm none is edited, and that `openapi.spec.ts` shows only the two route entries (`git diff`).

## 5. Backoffice (load the `web-conventions` skill first)

- [x] 5.1 `lib/demo-model.ts` (mark form validation, error wording by problem code, result display) and additions to `lib/collections-model.ts` (source label, application link shown by role, missed installments display), with Vitest tests (AC-S8B-16).
- [x] 5.2 `lib/queries.ts` and `lib/resources.ts`: booked loans list and mark; server route allow-list for the two paths if the backoffice proxy has one (check `lib/server.ts` and `server.test.ts`).
- [x] 5.3 Demo operator page (list and form, Simulated tag, "not allowed" for other roles), the Booked loan tag, application link (inert for Collections) and missed installments on the queue and case pages; component tests for the states: empty list, success, field error, 403, 409.
- [ ] 5.4 Layout check at 375, 768, 1280, 1920 and 2560 px against the real API under the heavy lock (`mkdir C:/wbc/.heavy.lock`, release after); record in `docs/ui-checks/`.

## 6. Documentation

- [ ] 6.1 `docs/assumptions.md` A-S8b-1 to 3; `docs/STATUS.md` rows and the acceptance totals; `docs/ROADMAP.md` CLX-001 row (booked loans linked); `docs/deferrals.md` the repayment simulation and the application-screen link, and the S8b mention in the S8a row; `docs/PLAN.md` status; a short demo script (book Maria, mark, sign in as Jun, load, open the case); `docs/acceptance/s8b-booked-loans-collections.md` totals.
- [ ] 6.2 Retro lines for anything that should become a rule (proposed as lines only; AGENTS.md, ADRs, config and skills are not edited).
