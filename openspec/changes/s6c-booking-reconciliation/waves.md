# Waves: s6c-booking-reconciliation

Status: approved
Preset: full (a role-guarded route over booking, decision and money records is added, so the `rules-auditor` review runs).
Branch: `feat/s6c-booking-reconciliation` (the current worktree; one branch and one PR for the slice, archive on this branch before the PR; nothing is pushed). Rebase on develop before the PR (never in a background command). Feature cutoff: Monday 30 Nov 6 PM.
Design gate: met (`PRODUCT.md` and `DESIGN.md` exist). The new section is shaped in `screens.md` (task 3.0) with `/impeccable shape` before Agent B builds it.
Pre-flight: change folder complete (proposal, design, specs, tasks); the S1, S2, S3 (booking, retry, queue), S10a and S10c rows in `docs/STATUS.md` are Done; S6c has no row yet and gets one in task 4.1. `proposal-verifier` runs first in `/ship-change`.
Shared-file owner: the main session (`packages/core/src/shared/*`, `packages/base/src/booking/booking.module.ts`, `apps/api/src/openapi.spec.ts`, the BFF allow-list and `server.test.ts`, `lib/resources.ts` and `lib/queries.ts` route entries, `apps/backoffice/test-support.tsx`, lockfile, `docs/STATUS.md`). No migration, no seed, no `app.module.ts` change, no change to `packages/contracts`. A parallel agent reports the change it needs instead of editing these.
Agent cap: 3 at a time. Every agent starts by checking its worktree has the branch's latest commit, reads `PRODUCT.md`, `DESIGN.md`, the change's specs and design, and loads `nestjs-conventions` or `web-conventions`.
Test database: one of your own per agent, `whitebank_test_s6c` (agent letters appended, e.g. `whitebank_test_s6c_a`), names containing `test`. NARROW gate only: eslint on changed files, typecheck of affected packages, only changed and related tests, one test command at a time; canary specs run once in wave 4 (routes and the BFF allow-list change). Heavy lock (`mkdir C:/wbc/.heavy.lock`) before any browser or dev-server step, released after; never stop a process this session did not start.
Hard rule for every wave: the F1, F2, F6 (S3), S3b and s10a acceptance suites and `apps/api/src/booking/booking-failure.spec.ts` are not edited and stay green (AC-S6C-17). Failing tests are written before the code they test.

## Wave table

| Wave | Sections (tasks) | Mode | Owner | AC ids | Priority |
|---|---|---|---|---|---|
| 1 | 1 Contracts freeze (1.0 to 1.6) | Serial | Main session | none directly; unblocks all | Must |
| 2 | 2 Reconciliation API (2.1 to 2.4) | Parallel | Agent A (`packages/base/src/booking` new service and controller route, `apps/api/src/acceptance/s6c`) | AC-S6C-01 to 14 (Must); 15 (Should) | Must (15 Should) |
| 2 | 3 Booking failed screen (3.0 to 3.3) | Parallel | Agent B (`apps/backoffice/components/booking-failed`, `lib/booking-failed`; reads the frozen DTO and mocks the API) | AC-S6C-16 | Must |
| 2 | Independent tests | Parallel | `test-engineer` (test files only, `apps/api/src/acceptance/s6c-independent`, from the acceptance file and the frozen DTO, never from the implementation) | AC-S6C-01 to 14 | Must |
| 3 | Gaps found by the independent tests; merge of A, B and the independent tests | Serial, main | Main session | as failing | Must |
| 4 | 3.4 layout check and real-API walkthrough under the heavy lock; 4 Docs and checks (4.1 to 4.4); `/spec-review`, manual run, `/code-review`, `rules-auditor`, `/impeccable critique`, drift check, retro (propose-only), archive on the branch, PR draft | Serial | Main session | all | Must |

Wave 2 holds three agents on disjoint folders: A owns the API folder and its acceptance tests, B owns the backoffice section, the test-engineer owns only the independent spec folder. B can run beside A because the DTO and the route path are frozen in wave 1 and its tests mock the API; the real-API walkthrough happens in wave 4. The independent tests are held unmerged until A's section lands.

The stored values and routes the tests rely on are exact in the acceptance file and spec: route `GET /queues/booking-reconciliation`, the seven check codes, outcome values `still_failed`, `booked_after_retry`, `other`, and the example terms (`150000.00`/24, `120000.00`/36, `149999.99` against `150000.00`, `20000.10`/7, `99999.99`/37, last balance `0.01`). `createApplicationInStatus` cannot build Booked (its type excludes it), so Booked cases come from the API (F1 and F2 flows) and every disagreement is built by SQL on `sim_loan_accounts`, `sim_schedule_rows`, `sim_disbursements` and `booking_requests` (none is append-only). `decision_records` and `case_history` are append-only, so a case with no or a decline decision record is inserted directly with the record absent or declined. No test inserts into `ruleset_versions`. A retry that fails again reads the expected attempts from the stored row, not a constant.

## Dependencies

- 2 after: 1.1, 1.2. 3 after: 1.1, 1.4, 1.5. 4 after: 2, 3.
- Cuts if time runs short, in this order: the layout polish of AC-S6C-16, AC-S6C-15 (Should), the `/impeccable critique`. Never cut: AC-S6C-03 (the failure-after-commit finding), AC-S6C-05 (exact schedule), AC-S6C-12 (read-only), AC-S6C-13 (labelled, no personal data), AC-S6C-14 (access), AC-S6C-17. The screen (AC-S6C-16) is Must; if it is cut the report stays readable through the API, but that drops a Must and is named in `docs/deferrals.md` whole.

## Tests a change invalidates

None is made wrong. Tests that enumerate and gain an entry or an unchanged-by-default:
- `apps/api/src/openapi.spec.ts`: two route lists gain `GET /queues/booking-reconciliation` (owner main, task 1.3).
- `apps/backoffice/server.test.ts`: allow-list cases for `queues/booking-reconciliation` (GET 200, POST 404) (owner main, task 1.4).
- `apps/backoffice/test-support.tsx` `mockApi`: an empty-report default for the new route (owner main, task 1.5), so `components/case/booking-failed-screens.test.tsx`, which counts alerts and mocks only the queue, runs unedited; Agent B checks that it does.
- `apps/backoffice/lib/shared/nav.test.ts` and `components/shared/ui-session.test.tsx`: no change (no nav entry is added); both run in the gate to prove it.
- Task 1.6's grep finds any other list that enumerates queue routes.

## Risks

- A check may disagree with what a reviewer calls consistent; each is one rule with a two-sided unit test and the definitions are in the acceptance file.
- The failure-after-commit finding relies on the simulator committing on its own connection (`adapters.ts:97`); if that changes, AC-S6C-03 changes with it.
- Time: cutoff is 6 PM today, so wave 2 runs three agents at once and wave 4 reviews run in fresh agents in one round.
- The decision-record rules depend on how offered terms are set for referrals; task 1.0 reads it before wave 2 starts.
