## Why

The PRD requirement LND-BKG-005 is "Booking failure handling with a visible exception queue and reconciliation report". S3 built the failure handling and the Booking failed queue; the roadmap marks the requirement Partial because there is no reconciliation report. Loan ops and the supervisor can see failed bookings but cannot see, in one place, whether a booked loan, its decision, its schedule and its disbursement still agree, nor how failed bookings ended. The case that matters most is already in the code: with the core switch at failure after commit (AC-S3-12), the core keeps the account while the application says Booking failed, and nothing lists that disagreement. Built as MVP scope (post-MVP slices count as MVP).

Ticket: none (this project uses no ticket keys). Requirement: LND-BKG-005 (LND-IH-007, LND-CMP-011, LND-BKG-004 are touched). Acceptance criteria: `docs/acceptance/s6c-booking-reconciliation.md` (AC-S6C-01 to 17; Must: 01 to 14, 16, 17). Briefing material read from `C:/Users/User/Desktop/work/whitecloak/project-challenge/references/WhiteBank Lending PRD.md`: the PRD gives only the one line above (section 6.6) and the journey table that ties CH-5 and ES-4 to BKG-001 to 005, so the report's meaning is an assumption (below).

## Assumption A-S6C-1 (written first, defines the report)

"Reconciliation report" means a **read-only, per-case consistency check over our own stored records**: for every booking case it compares the application status, the decision record, the loan account, the repayment schedule and the disbursement (and the booking request that links them), lists every case where they disagree with the finding and the expected and found values, and summarises the Booking failed cases and how their retries ended. It is **not** a comparison with the core: the simulated `CorePort` has no list or read method, and this slice does not extend the port (ADR-002). The "core" side of the check is the simulator's own tables that the adapters write, read through the database as the loan screen already does. The report and the screen say it is simulated and say what it compares. Recorded in `docs/assumptions.md` with A-S6C-2 (what counts as a booking case and a Booking failed case; the seven check codes) and A-S6C-3 (access: loan ops and the supervisor, reusing `view_booking_failed_queue`; shown on the Booking failed screen, not on Reports).

## What Changes

- **One read-only route** `GET /queues/booking-reconciliation` for loan ops and the supervisor, role-guarded in the backend: a list of cases with differences (each with its findings), counts of cases checked and consistent, and a summary of Booking failed cases with attempts, last failure reason and retry outcome (`still_failed`, `booked_after_retry`, `other`). `simulated: true`. Aggregates and ids only: no name, key or note.
- **A Reconciliation section on the existing Booking failed screen** (`/booking-failed`, which loan ops and the supervisor already open) below the queue, with the "Simulated" label, counts, differences linking to the case, the retry-outcome summary, and its own loading, empty and error states. No new top-level app, page or nav entry.
- **Scope rule: the real reconciliation against the core, repair actions, scheduled runs and exports are dropped whole**, not half-built, and named in `docs/deferrals.md` (see the acceptance file, Deferred).
- **No change to** F1, F2 or F6 outcomes, booking, retry, idempotency or maker-checker; no migration, no seed, no new role or action (`view_booking_failed_queue` is reused; `view_reports` stays with the supervisor, A47); the core port is untouched. **BREAKING**: none.

## Capabilities

### Modified Capabilities
- `loan-booking`: adds the booking reconciliation report, its checks, its access rule and its read-only guarantee (ADDED requirements). The existing exception-queue requirement is unchanged in wording.
- `staff-workspace`: the Booking failed screen gains the Reconciliation section (ADDED requirement; the existing "Loan ops works Booking failed cases from a queue" requirement is unchanged in wording).

## Impact

- `packages/core` (`shared`: report DTO), `packages/base/src/booking` (one service method and one route on the existing `BookingQueueController`, no new module), `apps/api` (route lists in `openapi.spec.ts`; no wiring change), `apps/backoffice` (`lib/booking-failed/` pure model, `lib/resources.ts`, `lib/queries.ts`, the BFF allow-list regex in `app/api/bff/[...path]/route.ts`, `components/booking-failed/`, the shared `mockApi` default in `test-support.tsx`).
- Tests affected (read, see design.md): `apps/api/src/openapi.spec.ts` (two route lists, route list canary updated in the task that adds the route), `apps/backoffice/server.test.ts` (BFF allow-list cases), `apps/backoffice/components/case/booking-failed-screens.test.tsx` (the screen makes a second request; handled by a `mockApi` default so existing alert counts do not change). The F1, F2, F6 (S3), S3b and s10a acceptance suites and `apps/api/src/booking/booking-failure.spec.ts` run unchanged.
- Docs in the same PR: `docs/assumptions.md` (A-S6C-1 to 3), `docs/deferrals.md`, `docs/ROADMAP.md` (LND-BKG-005 Partial to In, with what is cut), `docs/STATUS.md`, `docs/architecture.md` (the route, and the line that says no reconciliation report), `docs/PLAN.md`, `docs/ai-evidence.md`. No change to AGENTS.md, `docs/adr`, `openspec/config.yaml`, agents or skills.
