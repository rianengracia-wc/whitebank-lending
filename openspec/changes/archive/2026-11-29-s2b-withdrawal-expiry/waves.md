# Waves: s2b-withdrawal-expiry

Status: approved
Preset: full (the change adds a permission, `close_case`, and new states and transitions in the application state machine, so the `rules-auditor` review runs).
Branch: `feat/s2b-withdrawal-expiry` (the current worktree; one branch and one PR for the slice, archive on this branch before the PR; nothing is pushed). Feature cutoff: Monday 30 Nov, 6 PM.
Design gate: met (`PRODUCT.md` and `DESIGN.md` exist). The case-view additions are shaped in task 4.0 before the screen is accepted.
Pre-flight: change folder complete and `proposal-verifier` APPROVE (second pass); every S3 row in `docs/STATUS.md` is Done.
Shared-file owner: the main session (`app.module.ts`, `package.json` files and the lockfile, `packages/core/src/shared/*`, `packages/core/src/dto/*`, the migration, `packages/base/src/seed-data.ts`, `lib/resources.ts` and `lib/queries.ts` route entries, the proxy allow-list, `docs/STATUS.md`). A parallel agent reports the change it needs instead of editing these.
Agent cap: 3 at a time. Every agent starts by checking its worktree has the branch's latest commit, reads `PRODUCT.md`, `DESIGN.md`, the change's specs and design, and loads `nestjs-conventions` or `web-conventions`.
Test databases and ports: one throwaway database per agent (`whitebank_test_<letter>`, names containing `test`) and its own ports; nobody stops a process it did not start.
Hard rule for every wave: the existing F1, F2 and F6 acceptance suites are not edited and must stay green (AC-S2B-23).

## Starting point (disclosed)

Before this plan existed the main session wrote the implementation of tasks 1 to 5 directly, outside the flow: core contracts, the `closure` module, the migration, the sweep calls, the backoffice screen, its own tests (`apps/api/src/acceptance/s2b/`, `apps/backoffice/closure-screens.test.tsx` and unit tests) and the docs. All of it is uncommitted. It is treated as the draft of wave 1 and of the implementation sections: nothing in it counts as reviewed or independently tested until the waves below have run. The ticks in `tasks.md` are reset by wave 1 (see below). The self-written acceptance tests stay as supporting tests; the independent tests are the ones that gate.

## Wave table

| Wave | Sections (tasks) | Mode | Owner | AC ids | Priority |
|---|---|---|---|---|---|
| 1 | 1 Contracts freeze (1.1 to 1.4, 2.1, 2.2): re-read the core DTOs, statuses, `close_case`, `offerValidityDays`, the migration and the seed against the specs; fix what differs; commit as the frozen contract. Untick the tasks that the later waves have not yet verified. | Serial | Main session | none directly; unblocks all | Must |
| 2 | Independent tests | Parallel | `test-engineer` (test files only, in `apps/api/src/acceptance/s2b-independent/`, from the acceptance file and the frozen contracts, never from the implementation) | AC-S2B-01 to 11, 13 to 19, 23 (Must) | Must |
| 2 | 3 Rules and API review pass (3.1 to 3.4a): the main session checks the existing `closure` module, sweep calls and stamping against the design, with the agent below | Serial, alongside | Main session | AC-S2B-01 to 19 | Must |
| 2 | 4.0 Shape the case-view additions (Withdraw and Cancel dialogs with a reason, closure notice, offer expiry line) and write `screens.md`; the user confirms it | Serial, alongside, with the user | Main session | AC-S2B-20, 21, 22 (UX) | Must |
| 3 | 4 Staff console (4.1 to 4.3): bring the existing components in line with the confirmed `screens.md` | Parallel (one agent) | Agent A (`apps/backoffice`, after 4.0 is confirmed) | AC-S2B-20, 21, 22 | Must (AC-S2B-22 polish Should) |
| 3 | Gaps found by the independent tests | Serial, main | Main session | as failing | Must |
| 4 | 5 Tests tidy and 6 Docs (5.6 to 5.8, 6.1); scoped gate then the full cache-bypassed gate; `/spec-review`, `rules-auditor`, `/code-review` (fresh agents); `/impeccable critique` with P0 and P1 fixed; layout check at 375, 768, 1280, 1920 and 2560 px; real-API walkthrough as loan officer, approver, loan ops and supervisor; drift check; retro proposals (propose only); archive on this branch; PR draft; rebase on `develop` | Serial | Main session | all | Must |

Wave 2 has one agent (the test-engineer) and the main session; their folders are disjoint (test files versus reading the code). The independent tests may fail on first run: each failure is classified as a code gap, a test gap or a spec gap in wave 3 before anything is edited.

## Dependencies

- 2 after: 1. 3 after: 2 (the tests), 4.0 (the confirmed screens). 4 after: 2, 3.
- Cuts if time runs short, in this order: the layout check widths beyond 375 and 1280, AC-S2B-22 polish, AC-S2B-12 and AC-S2B-08 (Should), then the history-panel wording. Never cut: AC-S2B-06, AC-S2B-09, AC-S2B-11, AC-S2B-15 and AC-S2B-23.

## Risks

- The self-written code was shaped by me, so a blind spot in it can also be in my own tests; the independent tests and the fresh-agent reviews are the check on that.
- The sweep writes on a GET (A56); the `rules-auditor` should confirm it cannot double-write or leak a status to a role that may not see the case.
- The migration range 1764007000000-1764007999999 is registered in `openspec/slices.json`; another slice using the same range would collide.
- A local test Postgres is shared; each agent uses its own database name.

## UI check result (ship-change step 5)

- Real-API walkthrough (fresh migrate and seed on a throwaway database, API on 4200 and console on 4201 after a full build of both apps, under the heavy lock): signed in as the loan officer: the expiry line shows on an open offer; a blank reason keeps the dialog open with "Write the reason"; a filled reason withdrew the case and the page showed "Withdrawn by Paolo Tan ...: Borrower found another lender" with one history entry and no buttons; a Recommended case was cancelled the same way; a case past its expiry showed "The offer expired on ... without being accepted" and no buttons; an Offer accepted case showed both buttons. As approver, loan ops and supervisor: no closure buttons; loan ops got the expected 403 opening a withdrawn case. No console errors and no failed requests except those expected 403s. Not walked: the Compliance role (the API tests cover 403 and 401).
- Layout check (`docs/ui-checks/layout-check.md`) on four case views at 375, 768, 1280, 1920 and 2560 px: 20 combinations, 0 failures. The open Withdraw dialog at 375 px: no overflow, buttons 301 x 44 px inside the viewport.
- `/impeccable critique`: two isolated read-only assessments (no browser, one screenshot). No P0. P1 (fixed in code and screen tests): a server refusal vanished when the case flipped to closed; the dialog closed before the request settled so the typed reason was lost on failure; Cancel next to Cancel case was ambiguous (now Keep case open and Withdraw case); the quiet buttons sat above the recommendation and approval panels on referral cases (moved after them); a lapsed offer still read Open for acceptance (now says the period ended); the dialog lacked the applicant and amount summary (added). P2s done at the user's request (component tests, no re-walk): the reason field takes focus when the dialog opens and on a blank-reason error, focus moves to the closure notice after a successful close, a characters counter (n of 500) tied to the field, a clearer blank-reason message, the closure line split into the status sentence and a Reason line, and Expired is neutral. Already correct and left alone: the danger border on an invalid field (the shared input class styles aria-invalid). Not done: a danger-toned confirm button (the shared Button has no such variant).
- The fixed screen was re-tested with the component tests only; the browser walkthrough was not repeated after the P1 and P2 fixes (memory pressure on the machine); the user chose to continue on that basis.
