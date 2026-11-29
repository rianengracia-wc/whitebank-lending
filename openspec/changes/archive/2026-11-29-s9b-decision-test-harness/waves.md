# Waves: s9b-decision-test-harness

Status: approved
Preset: full (a state machine's change log and permissions are touched, so the `rules-auditor` review runs; the UI gates apply because `apps/backoffice` changes)
Acceptance: `docs/acceptance/s9b-decision-test-harness.md` (AC-S9B-01 to 10). Must: 01 to 09. Should (droppable, last wave): 10.
Shared-file owner: the main session. Migrations, module wiring, `openapi.spec.ts`, `schema.spec.ts`, `package.json`, the lockfile, STATUS, ROADMAP, `docs/deferrals.md`, `docs/assumptions.md`. A parallel agent reports the change it needs instead of editing these. Rebase on develop before the PR.
Not touched anywhere: `decide`, `DecisionService.replay`, decision records, S9a publish and rollback behavior, F1, F2 and F6 suites, AGENTS.md, `docs/adr`, `openspec/config.yaml`, agent files.

## Wave table

| Wave | Sections (tasks.md) | Mode | Owner | AC ids | Priority |
|---|---|---|---|---|---|
| 1 | 1 Contracts, 2 Data | Serial, main session | main | AC-S9B-01, 02, 06, 07 (types, pure compare, migration) | Must |
| 2a | 3 Backend | Parallel, worktree agent | implementer | AC-S9B-01 to 08 | Must |
| 2b | 4.1 to 4.6 Tests | Parallel, worktree agent | test-engineer | AC-S9B-01 to 08 | Must |
| 2c | 5 Staff screen | Parallel, worktree agent | UI implementer | AC-S9B-09 | Must |
| 3 | 3.3 route-list line, 4.7, 4.8, 6 Docs, merge | Serial, main session | main | AC-S9B-10 and regression | Should (4.7), Must (rest) |
| 4 | Gates and reviews (see below) | Serial | main and fresh agents | all | Must |

Wave 2 has three agents, the cap. 2a, 2b and 2c start only after wave 1 is committed.

## Wave 1 (serial, main session): contracts freeze
- 1.1 `test_run` in `RULESET_CHANGE_ACTIONS`; `RuleSetTestRunDto` (summary with `vsStored` and `vsLive`, rows with `stored`, `live`, `tested`, `changesVsStored`, `changesVsLive`, `status`, `reason`, `simulated: true`) in `packages/core/src/shared/rulesets.ts`.
- 1.2 Pure `compareDecision` and `summariseTestRun` in `packages/core`, with unit tests (both comparisons, knockout nulls).
- 2.1 Migration `1764008000000_ruleset_test_run.ts` widening the change-log action check; `schema.spec.ts` count.
- Exact stored values the tests may assert are named in the spec: `status` is `unchanged`, `changed` or `not_run`; the not-run reason is the fixed text in design D4; the change-log action is `test_run`; the note is `tested N, changed N, not run N`. Frozen here so the test-engineer does not guess.
- Commit, then fan out. Output: contracts committed; `ship-state.md` written.

## Wave 2 (parallel, at most 3 agents, isolation worktree)

### 2a Backend
- Module: `rulesets`. Owns: `packages/base/src/rulesets/**` (harness service method, controller route). Does not edit migrations, module wiring, `entities.ts`, `openapi.spec.ts`.
- Tasks 3.1, 3.2, 3.3 (controller only). ACs 01 to 08. after: wave 1.
- Reports the `openapi.spec.ts` route line it needs.

### 2b Tests (test-engineer)
- Owns: `apps/api/src/acceptance/s9b/**` (new files only). Works from `docs/acceptance/s9b-decision-test-harness.md`, the spec and the frozen contracts, never from 2a's code. Edits no existing test file; F1, F2, F6 and S9a suites stay untouched.
- Tasks 4.1 to 4.6, one test per criterion, named with the AC id, success, invalid input and unauthorized: ports spy, tables identical before and after, partial-inputs fixture, unknown id 404, pinned-version zero difference, older pinned record against live, change-log row, 401 and 403 for the six other roles, maker and checker both succeed.
- after: wave 1. Tests fail until 2a merges; that is expected.

### 2c Staff screen
- Gate before it starts: `/impeccable shape` for the test-run panel on the rule-set review, written to `openspec/changes/s9b-decision-test-harness/screens.md` and confirmed by the user. A result panel and table beside the version detail, not a bare stack; follows `web-conventions`.
- Owns: `apps/backoffice/components/rulesets-screen.tsx` (a `TestRunPanel`, possibly its own component file), `apps/backoffice/lib/ruleset-test-model.ts` and its test, `lib/resources.ts`, `lib/queries.ts`, the proxy allow-list entry for `POST /rulesets/:id/test-run`.
- Tasks 5.1 to 5.4. AC-S9B-09. after: wave 1 (contract) and the shape gate.
- Routes called: `POST /rulesets/{id}/test-run` (plus existing `GET /rulesets/{id}` and the change-log read).

## Wave 3 (serial, main session): merge and wire
- Merge 2a, 2b, 2c; add the route line to `openapi.spec.ts` (and the OpenAPI document); resolve anything the agents reported.
- 4.7 AC-S9B-10 seeded demo test (Should, droppable). 4.8 run F1, F2, F6 and S9a suites unedited.
- Docs 6.1 to 6.4 (own rows only): assumptions A-S9b-1 to 3, deferrals (remove the LND-DEC-004 row), ROADMAP and STATUS rows, module README, AI evidence.
- Scoped gate after each wave; the full cache-bypassed gate before the criteria check.

## Wave 4: gates and reviews (run by `/ship-change`)
1. Full cache-bypassed gate (lint, typecheck, test, build).
2. Criteria check against the acceptance file.
3. Fresh-agent reviews: `/spec-review`, `rules-auditor` (permissions, change-log append-only, no writes from the harness), `/code-review`.
4. UI: `/impeccable critique` with P0 and P1 fixed; layout check at 375, 768, 1280, 1920 and 2560 px; real-API walkthrough as Celia (maker, credit risk manager) and Leo (checker, tenant administrator) on a draft v3 with the Maria, Joel and Ramon seed.
5. Drift check, retro proposals (propose only, no rule-file edits), archive on this branch, rebase on develop, PR draft (not pushed). `ship-state.md` is written after every wave and gate.

## Droppable
AC-S9B-10 (Should) and its task 4.7 go first if time runs short. If dropped, say so in the PR; it does not touch any Must criterion.

## Open note
`docs/STATUS.md` still shows the S9a row as "In test" although s9a is merged on develop (b763e56). The main session owns that row; not edited here.

## UI check result (ship-change step 5)
- Critique: two isolated assessments (A design review 25/40; B detector: CLI clean on `test-run-panel.tsx` and `rulesets-screen.tsx`, in-browser overlay one true `nested-cards` finding). No P0. Fixed: P1 duplicated baselines (one statement when the stored version is the live version; one move list when the counts agree), P1 move not scannable (outcome badges with an arrow, heavier summary line), P1 live region (always mounted, `aria-live="polite"`, previous result stays visible while a run is in progress, `aria-disabled` instead of `disabled`), P2 nested card (panel is a divider section, not a bordered box), P2 unchanged score printed once, P2 "run again after you edit" only on a Draft. Left as is (P3): no staff text for reason codes (not in the contract), no result timestamp, no inner scroll for very long result lists, panel width at 1920 follows the console content column.
- Layout check at 375, 768, 1280, 1920, 2560 px on `/rulesets` with the panel open and a result showing: no failures (no overflow, content column centred, targets at least 44 px, cursors correct, one h1).
- Real-API walkthrough (API on 4310, console on 4311, own database `whitebank_demo_s9b`): as Leo (tenant administrator, checker) on v3 In review: Details, Run test, summary, badge move, row, Approve and publish and Reject in the same row; Published v2 gives "No differences"; as Celia (credit risk manager, maker): her own v3 shows no approve or reject, run works, change log reads "Leo Santiago ran a test of v3 ... tested 3, changed 1, not run 0". Only console error: `/favicon.ico` 404 (existing, not from this slice). Servers stopped afterwards.
- Not done: the persisted critique snapshot under `.impeccable/critique/`.
