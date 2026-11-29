# Waves: s10a-reports

Status: approved
Preset: full (the change touches permissions, `view_reports` and the supervisor-only routes, and the decision rules, so the `rules-auditor` review runs).
Branch: `feat/s10a-reports` (the current worktree; one branch and one PR for the slice, archive on this branch before the PR; nothing is pushed).
Design gate: met (`PRODUCT.md` and `DESIGN.md` exist). The Reports screen is shaped in task 4.0 before wave 3.
Pre-flight: change folder complete and `proposal-verifier` APPROVE (with two wording fixes applied); every S3 row in `docs/STATUS.md` is Done; the only open S4 row is the optional e2e.
Shared-file owner: the main session (`app.module.ts`, `package.json` files and the lockfile, `packages/core/src/shared/*`, `packages/contracts/src/*`, the proxy allow-list, `lib/resources.ts` and `lib/queries.ts` route entries, `docs/STATUS.md`). No migration in this slice. A parallel agent reports the change it needs instead of editing these.
Agent cap: 3 at a time. Every agent starts by checking its worktree has the branch's latest commit, reads `PRODUCT.md`, `DESIGN.md`, the change's specs and design, and loads `nestjs-conventions` or `web-conventions`.
Test databases: one throwaway database per agent (`whitebank_test_<letter>`), names containing `test`.
Hard rule for every wave: the existing F1, F2 and F6 acceptance suites are not edited and must stay green (AC-CMP-06).

## Wave table

| Wave | Sections (tasks) | Mode | Owner | AC ids | Priority |
|---|---|---|---|---|---|
| 1 | 1 Contracts freeze (1.1 to 1.4) | Serial | Main session | none directly; unblocks all | Must |
| 2 | 2 Related-party referral (2.1 to 2.4) | Parallel | Agent A (`packages/base/src/decisioning`, `simulators`, `test-support`) | AC-CMP-01, 02, 03, 04, 06 | Must |
| 2 | 3 Reports API (3.1 to 3.6) | Parallel | Agent B (`packages/base/src/reports`, report API tests) | AC-RPT-01, 02, 04, 05, 06, 07, 08, 09 (Must); 03, 10, CMP-05 (Should) | Must (03, 10, CMP-05 Should) |
| 2 | Independent tests | Parallel | `test-engineer` (test files only, from the acceptance file and the frozen contracts) | AC-RPT-01, 02, 04 to 09; AC-CMP-01 to 04 | Must |
| 2 | 4.0 Shape the Reports screen | Serial, alongside, with the user | Main session | AC-RPT-11 (UX) | Should |
| 3 | 4 Staff console (4.1 to 4.5) | Parallel (one agent) | Agent C (`apps/backoffice`, after wave 2 section 3 merges and 4.0) | AC-RPT-11 | Should (droppable) |
| 3 | 3.6 and 2.4 gaps found by the independent tests | Serial, main | Main session | as failing | Must |
| 4 | 5 Docs and checks (5.1 to 5.4), `/spec-review`, manual run, `/code-review`, `rules-auditor`, `/impeccable critique` and the layout check, drift check, retro, archive, PR draft | Serial | Main session | all | Must |

Wave 2 holds two implementers and the test-engineer on disjoint folders (A and B both live in `packages/base` but in different subfolders; B needs no persona, A needs no report code). The independent tests fail until sections 2 and 3 land and are held unmerged until both are merged. Agent C starts only after the report DTOs and routes are merged, so the screen is built against the real API.

## Dependencies

- 2 after: 1.1, 1.2. 3 after: 1.2, 1.3. 4 after: 1.4, 3.1, 4.0. 5 after: 2, 3, 4.
- Cuts if time runs short, in this order: AC-RPT-11 polish and the layout check, AC-RPT-10, AC-RPT-03 and CMP-05, then the whole of section 4 (the reports stay readable through the API). Never cut: AC-CMP-06, AC-RPT-08 and AC-RPT-09.

## Risks

- The related-party persona must reach the approve band (score 742) through the existing scorecard; if a seed value does not, Agent A tunes the persona only, never the scorecard or the rule set.
- Both agents use `packages/base/src/test-support`; A owns the persona helper, B uses its own history-row builders in `reports/`.

## UI check result (ship-change step 5)

- Real API walkthrough (fresh migrate and seed on a throwaway database, API on 4100 and console on 4101, started after a full build): signed in as the supervisor, Reports shown in the navigation, one h1 and three h2s; figures matched the API (3 submitted, 1 referred, 2 approved, 1 declined, SLA 1 of 1 within a day, the sanctions decline only as "Declined (restricted)", 1 overridden). A bad range (To before From) showed the message and sent no call; a good range sent the three requests; an empty range showed the three empty lines. Console: only a favicon 404 (not part of this slice).
- Layout check (`docs/ui-checks/layout-check.md`) on `/reports` at 375, 768, 1280, 1920 and 2560 px: 0 failures.
- Screenshots reviewed at 375 and 1280 px: tables become cards under 640 px, no sideways scroll.
- Not run: `/impeccable critique` (two isolated design assessments). Open for the user's decision at this gate.
- Not exercised in the browser: the other roles (the API tests cover 403 and 401), and the error state with a failing API (covered by the screen tests).
