## Context

S8a built the feed port with a `source` per loan on purpose ("s8b can add a second source without changing the load, the tables or the screens", S8a design D2) and one case per account number across sources. The F1 booking flow writes `sim_loan_accounts` and `sim_schedule_rows`, which have no due dates or missed status. The demo operator already controls the simulated world through `/dev/simulators` (action `control_simulators`, `DEMO_MODE`). Read first: `openspec/changes/archive/2026-11-29-s8a-collections-core/{design,tasks}.md`, `collections.service.ts`, `adapters.ts`.

## Goals / Non-Goals

**Goals:** LND-CLX-001 booked-loan part, whole: feed, ageing, case, link back, history, demo control, screens, tests.
**Non-Goals:** repayments and cure of booked loans, application-screen changes, a new role, a borrower login or app, any F1/F2/F6 behaviour change, edits to AGENTS.md, docs/adr, `openspec/config.yaml`, agent files or skills.

## Decisions

1. **New table, existing core tables untouched.** Migration `1764010000000_booked_loans_collections`: `sim_missed_installments (account_number text, installment int, due_date date, amount numeric(18,2), marked_at, PRIMARY KEY (account_number, installment))`, no foreign key to the caller's rows (the core's own rows, like the other `sim_*`), the `forbid_change()` trigger, and `ALTER TABLE collection_cases ADD application_id uuid NULL, ADD missed_installments jsonb NULL`. Additive, with `down`. The amount is copied from `sim_schedule_rows.instalment` at mark time, so the stored mark is what the core said then.
2. **Marking.** `POST /dev/booked-loans/{accountNumber}/missed-installments` `{installment, daysPastDue}` in a new `BookedLoansController` (prefix `dev/booked-loans`; `DevController` is `@Controller('dev/simulators')` with a `@Roles('demo_operator')` on each route, so it cannot hold them) registered in `DevModule`, each route with its own `@Roles('demo_operator')` and the same `DEMO_MODE` check as `DevController`; logic in a `BookedLoansService` in the simulators module. One transaction: find the account (404), check installment 1..tenor and daysPastDue 1..365 integers (422 field errors), insert with `ON CONFLICT DO NOTHING`; nothing inserted means 409 `INSTALLMENT_ALREADY_MISSED`, so two concurrent marks give one 201 and one 409. If a collection case exists for the account, append an `installment_missed` history entry in the same transaction. Due date = tenant today minus `daysPastDue` (A-S8b-1). `GET /dev/booked-loans` lists account, application id, borrower name, tenor and missed numbers. The mark does not open a case; the next load does (staff load or daily trigger), and the demo script says so (A-S8b-3).
3. **Feed.** `SimulatedDelinquencyFeed.getFeed(asOf)` adds one query: accounts with missed installments joined to `sim_loan_accounts`, `sim_schedule_rows`, `applications`, `applicants` and `sim_customers` (borrower name, join verified in task 1.1). Days past due = asOf minus the earliest due date (at least 1); overdue = decimal.js sum of the missed amounts; outstanding = balance of installment (earliest missed minus 1), else the principal, all from core rows, never recomputed in lending code (PRD P2, ADR-001). The same failure switch (`misbehave`) covers both sources. `DelinquentLoan` gains optional `applicationId` and `missedInstallments` (`{number, dueDate, amount}`); seeded loans leave them undefined, so the S8a conformance case still holds.
4. **The load changes by two columns.** The upsert writes `application_id` and `missed_installments`; the `opened` history detail gains source, application id and installment numbers; an existing case re-buckets as before (S8a D9c). Account numbers are unique across sources (`SIM-<10 digits>` versus `SIM-D-000n`). Cure stays "absent from the feed", which a booked loan never is: no repayments here (deferred whole).
5. **DTOs and screens.** Queue row and case detail gain `source`, `applicationId`, `missedInstallments`. Pure logic in `lib/collections-model.ts` (source label, link shown by role) and a new `lib/demo-model.ts` (mark form validation, error wording); data only through `lib/queries.ts` and `lib/resources.ts`; the Demo page keeps `requireUser` and shows "not allowed" to other roles. Load the `web-conventions` skill before the frontend wave.
6. **Roles.** The two routes use the existing action `control_simulators`, so the permission table is unchanged (AC-S8B-18). The Collections role still cannot read applications (AC-S8A-19); the link is inert for it.
7. **No seeder.** AC-S8B-19: reviewers book Maria through F1, then mark. A seeded booked loan would need a seeded booked application and would touch F1 data.
8. **Conflict rule for existing tests.** Before code, run the tests that list routes, tables, seeds or the demo operator's reach (`apps/api/src/openapi.spec.ts`, which asserts the route list equals its sorted `ROUTES` array and has an `S3_ROUTES` 401 table; `schema.spec`, `seed.spec`, `adapters.spec`; the S8a acceptance suite; `compliance-roles` and `simulators-roles` were read and hold no route list). Precedent: S8a updated the exact route list with a stated reason; adding the two routes to `ROUTES` and `S3_ROUTES` is allowed the same way. If an F1, F2 or F6 test needs any other edit, stop and escalate; never edit it.
9. **Labelling and logs.** `simulated: true` on both routes, the mark, the feed loan, the case and the history; borrower names are not logged (log-capture test, like AC-F1-31).

## Risks / Trade-offs

- [Assumed due dates] The core has none; the operator-chosen days past due is a demo device (A-S8b-1). It ages correctly with the as-of date; a real core would send its own.
- [Booked cases never cure] Deferred whole; the demo shows opening, bucket and linking only.
- [Exact route-list test] See D8.
- [Name join unverified] Checked in task 1.1 before code.
- [Concurrency] The unique key on the mark and the S8a load lock cover double marks and double loads; tests prove both.

## Spec gaps found

1. The PRD gives no delinquency output for booked loans and the simulated core has none, so this slice defines it (A-S8b-1).
2. The PRD does not say whether Collections may open the originating application; kept as no (S8a).
3. `external-ports` says the feed never reads the booking flow's loan tables; the delta modifies it.

## Assumptions to record in docs/assumptions.md

- A-S8b-1: installment due dates in the simulated core are set by the demo operator as days past due (1 to 365) at mark time; a marked installment stays missed.
- A-S8b-2: overdue is the sum of missed installments, outstanding the schedule balance before the earliest missed one, days past due from the earliest missed due date.
- A-S8b-3: no seeder; a booked loan comes from F1 or F2, then the mark; the mark does not open a case, the next feed load does.
