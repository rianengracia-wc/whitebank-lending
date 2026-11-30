# Waves: s9c-holiday-calendars

Status: approved
Preset: full (the turnaround report is a supervisor-only route and the new route has a role guard, so the `rules-auditor` review runs; no money and no state machine are touched).
Branch: `feat/s9c-holiday-calendars` (the current worktree; one branch and one PR for the slice, archive on this branch before the PR; nothing is pushed). Merge develop into the branch before the PR.
Design gate: met (`PRODUCT.md` and `DESIGN.md` exist). The timer line on the case and the queue row, and the turnaround note, are shaped in `screens.md` (task 4.0, `/impeccable shape`) before wave 2 starts the screens.
Pre-flight: change folder complete; `proposal-verifier` APPROVE; the S3 rows in `docs/STATUS.md` are Done (archived `2026-11-29-s3-hardening`).
Shared-file owner: the main session (`packages/core` index and `shared/dto.ts`, `apps/api/src/openapi.spec.ts`, `apps/api/src/app.module.ts`, `packages/base/src/entities.ts`, `seed.ts`, `seed-data.ts`, `seed.spec.ts`, the migration, the BFF allow-list, `lib/resources.ts` and `lib/queries.ts` route entries, lockfile, `docs/STATUS.md`). A parallel agent reports the change it needs instead of editing these.
Agent cap: 3 at a time. Every agent starts by checking its worktree has the branch's latest commit, reads `PRODUCT.md`, `DESIGN.md`, the change's specs and design, and loads `nestjs-conventions` or `web-conventions`.
Test database: one of your own per agent, `whitebank_test_s9c` (agent letters appended, e.g. `whitebank_test_s9c_a`), names containing `test`. NARROW gate only: eslint on changed files, typecheck of affected packages, only changed and related tests, one test command at a time; canary specs run once in wave 4. Heavy lock (`mkdir C:/wbc/.heavy.lock`) before any browser or dev-server step, released after; never stop a process this session did not start.
Hard rule for every wave: the F1, F2, F6 (S3), S2b, s8 and s10b/c acceptance suites are not edited and stay green (AC-HOL-17); the only existing acceptance test edited is s10a AC-RPT-05 (AC-HOL-18). Failing tests are written before the code they test.

## Wave table

| Wave | Sections (tasks) | Mode | Owner | AC ids | Priority |
|---|---|---|---|---|---|
| 1 | 1 Contracts freeze and the shared rule (1.1 to 1.6), then the whole calendar API: 2.1 to 2.4 (migration, entities, service, controller, module wiring, seeder `holiday-calendar` appended last in `SEEDERS`, `seed.spec.ts` updated) | Serial | Main session | AC-HOL-01 to 09 | Must |
| 2 | 3 Turnaround report in business time (3.1 to 3.4) | Parallel | Agent A (`packages/base/src/reports`, `apps/api/src/acceptance/s9c/turnaround-business-time*`, the s10a AC-RPT-05 re-pin) | AC-HOL-14, 15, 18 | Must |
| 2 | 4 Backoffice: 4.0 shape, 4.1 to 4.3 timer and queue, then 4.4 reports line | Parallel (one agent, 4.4 last) | Agent B (`apps/backoffice` files `lib/referrals`, `components/case/referral-review.tsx`, `components/referrals`, `lib/reports`, `components/reports`) | AC-HOL-10 to 13, 16 | Must |
| 2 | Independent tests | Parallel | `test-engineer` (test files only, `apps/api/src/acceptance/s9c-independent`, from the acceptance file, the specs and the frozen DTOs, never from the implementation) | AC-HOL-01 to 04, 14, 15 | Must |
| 3 | Gaps found by the independent tests | Serial, main | Main session | as failing | Must |
| 4 | 4.5 layout check and real-API walkthrough under the heavy lock; 5 Docs and checks (5.1 to 5.3); `/spec-review`, manual run, `/code-review`, `rules-auditor`, `/impeccable critique`, drift check, retro (propose-only), archive on the branch, PR draft | Serial | Main session | all | Must |

Wave 2 holds two implementers and the test-engineer on disjoint folders. The independent tests are held unmerged until section 3 lands. Agent A reads the calendar through the `HolidaysService.current()` that wave 1 merged; Agent B builds against the frozen `HolidayCalendarDto`, `slaInfo` signature and `useHolidayCalendar()` and mocks the route in its tests.

The values the tests rely on are exact in the acceptance file and the specs: dates and instants in Manila time (Fri 2026-11-27 17:00 to Tue 2026-12-01 09:00 = 16 h; Fri 2026-11-20 17:00 to Mon 2026-11-23 09:00 = 57 600 s; the due instant Tue 2026-12-01 10:00; 2026-11-01 a Sunday holiday; 2027-12-25 a Saturday holiday), `businessDaysOnly: true`, `calendarVersion: 1`, the wording "Not counted: Sat 28 Nov, Sun 29 Nov, Mon 30 Nov (Bonifacio Day)" and "Simulated calendar". Test data is inserted by SQL; every test sets its own clock.

## Tests a change invalidates or enumerates (named so the merge does not stall)

| Test | How it changes | Wave |
|---|---|---|
| `apps/api/src/acceptance/s10a/reports.acceptance.spec.ts` AC-RPT-05 (uses the real `Date.now()`) | Seeds on 2026-11-17 and 2026-11-18 and overrides `CLOCK`; expectations unchanged. AC-RPT-04 (fixed `T0`) is not edited | 2 (A) |
| `packages/base/src/seed.spec.ts` (`NAMES`, `TABLES` and the exact `counts`) | `holiday-calendar` appended to `NAMES` last; `holiday_calendars: 1` and `holidays: <seeded count>` added to the counts (the plan rule: seeder names and counts are updated in the same task; this replaces the "presence only" wording of task 2.4) | 1 |
| `packages/base/src/schema.spec.ts` (information_schema snapshot, migration down round trip) | Snapshot gains the two tables, the check, keys and the trigger; the `down` must drop them so the round trip passes | 1 |
| `apps/api/src/openapi.spec.ts` (route lists) | `GET /holiday-calendar` added to the two lists | 1 |
| `apps/backoffice/server.test.ts` and the BFF allow-list | `holiday-calendar` entry and one case | 1 |
| `apps/backoffice/components/case/referral-screens.test.tsx` (asserts "target 1 business day" and "Target: 1 business day; referred 3 h ago", lines 50 and 79) | Not edited: the calendar route is unmocked there, so the no-calendar path returns the old text (AC-HOL-13). Agent B checks this first; if `mockApi` answers the route with data, the route is excluded from the default instead of editing these | 2 (B) |
| `apps/backoffice/lib/referrals/referral-model.test.ts` | Existing cases kept; new ones added beside them | 2 (B) |
| Reports screen tests and `lib/reports/reports-model.test.ts` | The turnaround section gains the business-time line and `targetText` reads "1 business day"; only those assertions change | 2 (B) |
| Any test that counts migrations or lists seeders | Use `ds.migrations.length` and presence; grep in 1.6 | 1 |

## UI layout check before editing

`docs/ui-checks/layout-check.md` runs once, before Agent B edits, on the three existing pages the section changes: the case page (referral panel), the referral queue and the Reports screen. Any older failure is fixed in the plan (a task in Agent B's section), not found in wave 4.

## Dependencies

- 2.x after: 1.1 to 1.3. 3 after: 1.1, 1.3 and the wave 1 service. 4 after: 1.1, 1.3, 1.5. 5 after: 2 to 4.
- Dropped whole, named in `docs/deferrals.md` in 5.1: the calendar editor under maker-checker, Islamic and local holidays, business hours inside a day, per-team calendars, breach alerts and other SLA targets.

## Result log

- Wave 1 (main): af60e53. Wave 2: turnaround by main (f129ad2, the agent plan was folded into the main session because the report change was small and the calendar service it reads was already in), backoffice by Agent B (merged), independent tests by test-engineer (19, all pass, no disagreement with the acceptance file). Wave 3: no gaps from the independent tests; one gap found by the non-regression run instead (below).
- Non-regression run (f2, s3, s10a incl. s10a-independent, intake, decisioning, booking, auth, s2b, s10c): 494 of 496 passed; the 2 failures were the s10a-independent AC-RPT-05 cases, which read the real clock and failed on Monday 30 Nov (Bonifacio Day). Re-pinned to a fixed Thursday noon, 49 of 49 pass (AC-HOL-18, design D10 updated).
- Reviews (fresh agents): rules-auditor PASS; spec-review and code-review: 1 blocking (ops-reports delta scenario retitled; restored), should-fix and nits applied (task path drift, `slaDetail` once per render, a comment on end-before-start pairs); seed.spec exact counts kept (the plan rule requires them).
- UI check (heavy lock taken and released, own ports 4121 and 4122, own database whitebank_test_s9c, servers stopped): real API, as the loan officer (queue row "under 1 h of business time since referral", case timer "Target: 1 business day; under 1 h of business time since referral. Due Wed 2 Dec, 00:00. Not counted: Mon 30 Nov (Bonifacio Day). Simulated calendar.") and as the supervisor (Reports turnaround note "Business time: weekends and holidays are not counted (calendar v1). Simulated calendar."). No horizontal scroll at 375, 768, 1280, 1920 and 2560 px on the case, queue and reports; the only console error is the existing favicon 404. `/impeccable critique` not run (see the question to the user).
