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

## Reviews (ship-change step 4, one round)

- spec-review: 1 blocking (docs of task 4.1 not yet written; written afterwards), 4 non-blocking (Swagger decorators absent, left as no neighbouring booking controller has any; duplicate React keys, fixed; findings read alike for one code, fixed by leading with the API sentence; spec wording on the guard, fixed).
- rules-auditor: PASS (guards, GET only, read-only snapshot, decimal.js, no personal data, no change to booking or retry). Non-blocking: no tenant predicate, now in docs/deferrals.md and A-S6C-3.
- code-review: 1 blocking (duplicate React keys for repeated finding codes; test written first and failed, then fixed), 3 non-blocking (money shape regex in the model, `?from=booking-failed` back link already used by the queue, focus ring token). Left: the money-shaped regex guesses from the value, the DTO has no money flag.

## UI check result (ship-change step 5)

- Real API walkthrough (own database `whitebank_test_s6c_ui`, migrated and seeded, API on 4310 and console on 4311 after a build of both; the servers were mine and are stopped, the heavy lock is released): five applicants booked through the API: one clean, one core timeout, one failure after commit, one clean then tampered by SQL (disbursement "149999.99", last balance "0.01"), one timeout then retried. Signed in as Marco (loan ops) and Ella (supervisor): `/booking-failed` showed the queue (2 failed) and the Reconciliation section with Simulated, the basis sentence, "5 checked, 3 consistent, 2 with differences", the failure-after-commit case (`ACCOUNT_BEFORE_BOOKED`), the tampered case with its two findings in words, and "3 cases had a failed booking: 1 booked after retry, 2 still failed" with attempts and reasons; every row links to its case; no button in the section; the nav has no new entry; console: 0 errors. The report from the API matched the screen.
- Layout check (`docs/ui-checks/layout-check.md`) on `/booking-failed` at 375, 768, 1280, 1920 and 2560 px: 0 failures. Screenshot at 375 px reviewed: no sideways scroll, rows readable.
- Fixed after the walkthrough: the sentence "a loan account, a repayment schedule but the application is not Booked" now joins the list with "and" (service unit and s6c tests rerun green).
- Not run: `/impeccable critique` (two isolated assessments); open for the user's decision at this gate. Not exercised in the browser: the report's own error state (covered by the component tests) and roles that get 403 (covered by the API tests). Known nit: the section heading's accessible name reads "ReconciliationSimulated" because the tag sits inside the h2, the same pattern as the Reports sections.

## Critique result (run at the UI gate, at the user's choice)

`/impeccable critique` on the Reconciliation section, two isolated assessments (A design review, B detector and browser evidence): 22/36 over nine heuristics (heuristic 5 n/a), Acceptable, 0 P0, 1 P1, 2 P2, 2 P3. Detector 0 findings; contrast, targets, cursor and focus ring all passed. Snapshot `.impeccable/critique/2026-11-30T07-05-15Z__booking-failed-reconciliation-section-tsx-81776d3c.md`.

Fixed at the user's direction (applicant name option and all fixes), tests first (they failed to compile or assert before the code):
- P1 cases were shown only as a hash: each case and failed-booking row now carries `applicantName` (DTO, service, AC-S6C-13 changed from "no applicant name" to "no more personal data than the queue shows", spec, A-S6C-3, design D10, acceptance and independent tests).
- P2 outcome: a badge in the tone of the status it stands for (`StatusBadge` gained an optional `label`), name and ref and outcome in one first column.
- P2 hierarchy: three labelled figures with the difference count in the problem tone only above zero, a top border between the queue and the section, a `text-base` summary heading.
- P3 wording and context: "The simulated core holds...", an "As of" time from `generatedAt`; each finding has a red left marker so a green Booked badge does not read as fine.
- Accessibility: the row `aria-label` is removed so the visible text (name, ref, status, findings) is the link name (label in name); the Simulated tag moved out of the h2, so the heading and region name is "Reconciliation".

Re-checked after the fixes under the lock (own servers on 4310 and 4311, database `whitebank_test_s6c_ui`, stopped, lock released): layout check on `/booking-failed` at 375, 768, 1280, 1920 and 2560 px: 0 failures; screenshot at 375 px reviewed.

Retro (user approved both): AGENTS.md Working process items 10 and 11 added (derived numbers come from the test or code; UI agents commit the failing test first), committed c6cacda.
