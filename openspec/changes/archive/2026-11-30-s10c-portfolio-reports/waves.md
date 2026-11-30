# Waves: s10c-portfolio-reports

Status: approved
Preset: full (a supervisor-only route guard and money figures are touched, so the `rules-auditor` review runs).
Branch: `feat/s10c-portfolio-reports` (the current worktree; one branch and one PR for the slice, archive on this branch before the PR; nothing is pushed). Merge develop into the branch before the PR.
Design gate: met (`PRODUCT.md` and `DESIGN.md` exist). The new section is shaped in `screens.md` (task 3.0) before wave 3.
Pre-flight: change folder complete; `proposal-verifier` APPROVE; the S8a rows and the S10a rows in `docs/STATUS.md` are Done (S8a merged in develop 90affca, S10a in develop).
Shared-file owner: the main session (`packages/core/src/shared/*`, `apps/api/src/openapi.spec.ts`, the BFF allow-list, `lib/resources.ts` and `lib/queries.ts` route entries, lockfile, `docs/STATUS.md`). No migration, no seed, no `app.module.ts` change. A parallel agent reports the change it needs instead of editing these.
Agent cap: 3 at a time. Every agent starts by checking its worktree has the branch's latest commit, reads `PRODUCT.md`, `DESIGN.md`, the change's specs and design, and loads `nestjs-conventions` or `web-conventions`.
Test database: one of your own per agent, `whitebank_test_s10c` (agent letters appended, e.g. `whitebank_test_s10c_a`), names containing `test`. NARROW gate only: eslint on changed files, typecheck of affected packages, only changed and related tests, one test command at a time; canary specs run once in wave 4 (routes and the BFF allow-list change). Heavy lock (`mkdir C:/wbc/.heavy.lock`) before any browser or dev-server step, released after; never stop a process this session did not start.
Hard rule for every wave: the F1, F2, F6 (S3), S3b, s10a and s8a acceptance suites are not edited and stay green (AC-RPT5-13). Failing tests are written before the code they test.

## Wave table

| Wave | Sections (tasks) | Mode | Owner | AC ids | Priority |
|---|---|---|---|---|---|
| 1 | 1 Contracts freeze (1.1 to 1.4) | Serial | Main session | none directly; unblocks all | Must |
| 2 | 2 Collections performance API (2.1 to 2.5) | Parallel | Agent A (`packages/base/src/reports`, `apps/api/src/acceptance/s10c`) | AC-RPT5-01 to 07, 09, 10 (Must); 08, 11 (Should) | Must (08, 11 Should) |
| 2 | Independent tests | Parallel | `test-engineer` (test files only, `apps/api/src/acceptance/s10c-independent`, from the acceptance file and the frozen DTO, never from the implementation) | AC-RPT5-01 to 07, 09, 10 | Must |
| 3 | 3 Reports screen (3.1 to 3.3) | Parallel (one agent) | Agent B (`apps/backoffice`, after wave 2 section 2 merges) | AC-RPT5-12 | Should (droppable) |
| 3 | Gaps found by the independent tests | Serial, main | Main session | as failing | Must |
| 4 | 3.4 layout check and real-API walkthrough under the heavy lock; 4 Docs and checks (4.1 to 4.4); `/spec-review`, manual run, `/code-review`, `rules-auditor`, `/impeccable critique`, drift check, retro (propose-only), archive on the branch, PR draft | Serial | Main session | all | Must |

Wave 2 holds one implementer and the test-engineer on disjoint folders. The independent tests are held unmerged until section 2 lands. Agent B starts only after the DTO and route are merged, so the screen is built against the real API.

The stored values and routes the tests rely on are exact in the acceptance file (route, rate strings with 4 digits, `null` rule, `lowVolume` at 9 and 10, outcomes counted as reached, example figures 0.7500, 0.5000, 0.2500, 11650.50). Test data is inserted by SQL into the S8a tables (cases, contacts, promises); no seed is used.

## Dependencies

- 2 after: 1.1, 1.2. 3 after: 1.1, 1.3, 2.4. 4 after: 2, 3.
- Cuts if time runs short, in this order: AC-RPT5-12 polish and the layout check, AC-RPT5-11, AC-RPT5-08, then the whole of section 3 (the report stays readable through the API). Never cut: AC-RPT5-04 (exact money), AC-RPT5-07 (null rates), AC-RPT5-09 (no personal data), AC-RPT5-10 (access), AC-RPT5-13.

## Tests a change invalidates

None is made wrong. Tests that enumerate and gain an entry: `apps/api/src/openapi.spec.ts` (two route lists, owner main, task 1.2), `apps/backoffice/reports-screens.test.tsx` and `lib/reports-model.test.ts` (a fourth section; the existing three-report assertions stay, owner Agent B), and any BFF allow-list test found by task 1.4.

## Risks

- Cured cases keep the overdue amount of the last feed load; the screen note and A-S10c-2 say recovery is "left the feed", not cash.
- Cohort by creation day, 4 simulated cases: every rate is coarse; the low-volume note is the mitigation.
- The `range()` split (D6) touches the s10a code path: the `s10a` and `s10a-independent` suites are the guard and are run in the narrow gate with Agent A's tests.

## UI check result (ship-change step 5)

- Real API walkthrough (my own database `whitebank_test_s10c_ui`, migrated and seeded, API on 4210 and console on 4211 after a full build; the servers were mine and are stopped, the heavy lock is released): feed loaded as Jun (4 cases), three contacts, one open promise and one cured case added by SQL (the clock was outside contact hours). Signed in as the supervisor Ella: Reports in the navigation, one h1 and four h2s; the new section showed Simulated, "Based on 4 cases: rates are indicative only.", contact rate 67% (2 of 3), promise-kept "No data yet" (0 kept, 0 broken, 1 open), cure rate 25% (1 of 4), recovery 4% (PHP 3,250.00 of PHP 78,950.49), the bucket table with a totals row and the footnote; the figures matched `GET /reports/collections-performance`. The other three sections showed their own empty lines (no applications in this database), which also showed that one report's state does not hide the others. Console: only a favicon 404 (not part of this slice).
- Layout check (`docs/ui-checks/layout-check.md`) on `/reports` at 375, 768, 1280, 1920 and 2560 px: 0 failures. Screenshot at 375 px reviewed: cards under 640 px, no sideways scroll.
- Not run: `/impeccable critique` (two isolated assessments); open for the user's decision at this gate. Not exercised in the browser: other roles (the API tests cover 403 and 401) and the API-failing state (covered by the screen tests).
- Reviews (fresh agents, one round): spec-review no blocking, rules-auditor PASS, code-review no blocking. Fixed: two stale comments. Left, non-blocking: the whole-percent rounding can show 100% for 0.995 or more (the counts sit next to it), the scenario name AC-RPT5-07 is used twice in the spec, inner SQL aliases `k` and `p` repeat their CTE names, no automated test for the four-report no-horizontal-scroll (the layout check covers it).

## Critique result (run after the gate, at the user's choice)

`/impeccable critique` on the new section, two isolated assessments (design review A, detector and browser evidence B): 23/32 (heuristics 7 and 10 n/a), 0 P0, 1 P1, 3 P2. Snapshot `.impeccable/critique/2026-11-29T18-43-26Z__apps-backoffice-components-reports-screen-tsx.md`. Fixed at the user's direction (P1 and the two cheap P2s), tests first: text in the section moved from 60 and 70 percent ink (measured 3.02:1 and 4.22:1) to 80 percent (guard test, not re-measured in a browser); the low-volume note is a tinted info block; the "Recovery" figure is labelled "Overdue cleared". Left as debt: the nine-column table, a reason under "No data yet", a top border on the Totals row. Servers stopped, lock released.
