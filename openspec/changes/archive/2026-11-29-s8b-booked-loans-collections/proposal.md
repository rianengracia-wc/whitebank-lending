## Why

F7 step 1 says the daily core feed places a delinquent loan in a bucket. After S8a the feed only reads four seeded loans that are not linked to anything, so a loan booked through F1 (Maria) or F2 (Joel) can never reach Collections. This slice (LND-CLX-001, booked-loan part; ROADMAP S8b) makes the feed also read loans booked through the simulated core, lets the demo operator mark an installment missed (demo mode only, labelled simulated) so a booked loan ages into a bucket, and opens a collection case that links back to its application. Criteria: `docs/acceptance/s8b-booked-loans-collections.md` (AC-S8B-01 to 19).

## What the simulated core exposes (checked first, as the plan requires)

Read in `migrations/1764000000000_initial_schema.ts`, `simulators/adapters.ts`, `simulators/schedule.ts` and `collections/collections.service.ts` on develop 01dd918:

- `sim_loan_accounts` (account number `SIM-<10 digits>`, principal, tenor, annual rate, totals, `application_id`, `created_at`) and `sim_schedule_rows` (per installment: number, instalment, interest, principal, balance). Written by `SimulatedCore.createLoanAccount`.
- It has **no due dates, no paid or missed status and no delinquency output**. The only feed is `SimulatedDelinquencyFeed`, which reads `sim_delinquent_loans` (source `seed`); `DelinquencyFeedPort`, `DelinquentLoan.source` and the case table's `source` column already exist for a second source (S8a design D2).
- So the core has to be extended, as new simulated tables only (existing `sim_*` tables stay untouched). Unverified: how `sim_customers` and `applicants` map to the borrower name (read in task 1.1 before any code).

## What Changes

- New simulated table `sim_missed_installments` (account, installment number, due date, amount, marked time; unique per account and installment; update and delete refused by the existing `forbid_change()` trigger). Due dates are an assumption (A-S8b-1): the operator states how many days past due.
- `SimulatedDelinquencyFeed` also returns booked loans that have a missed installment, as source `booked`, with figures from the core schedule (overdue = sum of missed installments, outstanding = schedule balance before the earliest missed one, days past due from the earliest missed due date and the as-of date), the application id and the missed installments. Seeded loans stay as they are.
- `collection_cases` gets `application_id` (nullable) and the missed installments; the load, queue, overview and case detail carry source and link; the `opened` history entry records source, application and installments; a new `installment_missed` entry is written when a case already exists. Contact rules, promises and the Collections role guard are unchanged.
- Demo operator routes `GET /dev/booked-loans` and `POST /dev/booked-loans/{accountNumber}/missed-installments` (action `control_simulators`, demo mode only, 403 otherwise). No role gains or loses an action.
- Screens: the Demo operator page lists booked loans and has the mark form; the Collections queue and case pages show the Booked loan tag, the application link (inert for Collections, which cannot open applications) and the missed installments.
- Migration `1764010000000_booked_loans_collections`; no seeder (a booked loan comes from running F1 or F2); docs: assumptions, STATUS, ROADMAP, deferrals, ui-checks note.

## Deferred whole (docs/deferrals.md)

Repayment or "mark installment paid" simulation (a booked case therefore never cures here), and showing the case on the application screen (it would change F1/F2 screens and tests that stay unedited). Reminders, restructuring and write-off stay as in S8a.

## Capabilities

### Modified Capabilities
- `external-ports`: the feed port requirement no longer says "never from the loan tables of the booking flow"; the adapter reads the simulated core's booked loans.
- `collections`: booked loans in the feed, the application link, history entries, labelling.
- `access-control`: the demo operator's reach grows by two guarded routes (same action as the switches).

## Impact

- `packages/contracts` (`DelinquentLoan` gains optional `applicationId`, `missedInstallments`), `packages/core` (DTOs, problem code), `packages/base` (migration, simulator adapter, collections service, dev controller), `apps/api` (wiring, acceptance `s8b/`), `apps/backoffice` (demo page, collections pages, models, queries, resources).
- Tests that can break: the exact route list in `apps/api/src/openapi.spec.ts` (its `ROUTES` array and `S3_ROUTES` 401 table, read), `seed.spec` and `schema.spec` table lists, the S8a acceptance suite if it asserts the exact feed. Conflict rule in design D8.
- PRD IDs: LND-CLX-001, LND-CLX-004, LND-IH-007, LND-CMP-011. Assumptions A-S8b-1 to A-S8b-3. No ticket key in this project.
