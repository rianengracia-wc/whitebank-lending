# Waves: s9a-fixes

Status: approved
Preset: full (a state machine, maker-checker and a migration are touched, so the `rules-auditor` review runs; the UI gates apply because `apps/backoffice` changes)
Acceptance: `docs/acceptance/s9a-ruleset-publish.md`. Must: AC-S9A-29, 30, 05, 12, 20, 21 (items 1 to 3 and the tests of 6). Should (droppable whole, last wave): items 4, 5, 6, 7, 8 as a unit each: AC-S9A-32 (4), AC-S9A-22/23 no-sleep (5), the six tests (6), AC-S9A-31 (7), AC-S9A-33 (8). A dropped item is dropped whole and named in `docs/deferrals.md`.
Shared-file owner: the main session. Migration, `packages/base/src/test-support/index.ts`, `schema.spec.ts`, module wiring, `openapi.spec.ts`, `package.json`, lockfile, `docs/STATUS.md`, `docs/acceptance/s9a-ruleset-publish.md`, `docs/deferrals.md`. A parallel agent reports what it needs instead of editing these. Merge develop into the branch before the PR.
Not touched anywhere: `decide`, `DecisionService.replay`, decision records, the S9b test-run service and panel behavior, F1, F2 and F6 suites, AGENTS.md, `docs/adr`, `openspec/config.yaml`, agent files, skills.
Database: `whitebank_test_s9a_fixes`, one test command at a time. Heavy lock `C:/wbc/.heavy.lock` only around browser and dev-server steps.

## Wave table

| Wave | Sections (tasks.md) | Mode | Owner | AC ids | Priority |
|---|---|---|---|---|---|
| 1 | 2.2 migration, 2.4 `shiftRulesetDates` helper, 5.1 acceptance rewording (criteria only) | Serial, main session | main | AC-S9A-30, 12, 05 (criteria) | Must |
| 2a | 2.1, 2.3 service | Parallel, worktree agent | backend implementer | AC-S9A-29, 31 | Must (2.1), Should (2.3) |
| 2b | 1.1, 1.2 (new guard spec), 1.3 acceptance part, 4.1 to 4.5 tests | Parallel, worktree agent | test-engineer | AC-S9A-29, 30, 12, 05, 20, 21, 22, 23, 18, 31 | Must, Should |
| 2c | 1.3 model part, 3.1, 3.2 console | Parallel, worktree agent | UI implementer | AC-S9A-05, 31, 32, 33 | Must (copy), Should |
| 3 | merge of 2a to 2c, 5.1 STATUS note, full narrow gate | Serial, main session | main | all, regression | Must |
| 4 | Reviews and gates (below) | Serial | main and fresh agents | all | Must |

Wave 2 has three agents, the cap. They start only after wave 1 is committed. Tests are written first: 2b's tests fail until 2a and 2c merge, which is expected, and each failing test is run once and its failure recorded in `ship-state.md` before the merge.

## Wave 1 (serial, main session): freeze
- No DTO or route changes, so the contract is the existing one. Frozen here: migration `1764013000000_ruleset_guard_transitions.ts` (allowed steps draft to in_review, in_review to draft or published, published to archived; `drafted_by`, `approved_by`, `published_at` frozen once set; message text starts `ruleset_versions is append-only`), and the helper `testing.shiftRulesetDates(ds, version, ms)`.
- Exact values tests may assert: rollback to v1 and invalid submit or approve answer 422 with problem field `authorityLimits`; guard errors match `/append-only|cannot/`; the passed-date approval note is `The requested date had passed, so it took effect at approval` (existing).
- Acceptance file reworded first (AC-S9A-05 text, AC-S9A-29 to 33 rows) so the test-engineer works from criteria.
- Commit, write `ship-state.md`, fan out.

## Wave 2 (parallel, at most 3 agents, isolation worktree)

### 2a Backend
- Owns `packages/base/src/rulesets/rulesets.service.ts` only. No migration, wiring, test-support edits.
- 2.1 `assertValid` in `rollback`, `submit`, `approve` (422); 2.3 `edit` ignores an unchanged stored date (compare by instant). after: wave 1.

### 2b Tests (test-engineer)
- Owns `apps/api/src/acceptance/s9a/**` and a new `packages/base/src/rulesets/rulesets.guard.spec.ts`. Works from the acceptance file, spec delta and frozen contracts, never from 2a's code. F1, F2, F6 and S9b suites untouched; `schema.spec.ts` stays with main.
- Tasks 1.1, 1.2, 1.3 (acceptance part), 4.1 to 4.5. One test per criterion named with its AC id. No `sleep` or real wait left in `ruleset-effective-dates.acceptance.spec.ts`.

### 2c Console
- Owns `apps/backoffice/lib/ruleset-model.ts`, `components/rulesets-screen.tsx` and their tests (`ruleset-model.test.ts`, `rulesets-screens.test.tsx`). `rulesets-test-run-screens.test.tsx` and `test-run-panel.tsx` are read-only; no new route, so no proxy allow-list change.
- Loads `web-conventions` first. Tasks 3.1, 3.2 (copy, tenant zone, a11y, state kept); tests first. Uses the shared `Select` and `Disclosure`; no `fetch` in components.

## Wave 3 (serial, main session)
- Merge 2a, 2b, 2c; STATUS note; schema canary (migration added). Narrow gate: eslint on changed files, typecheck of base, core, backoffice, api, changed and related tests only. F1, F2, F6 suites run once, unedited.

## Wave 4 (gates and reviews)
- Independent test-engineer pass on the Must criteria, spec-review, code-review, `rules-auditor`, each in a fresh agent.
- Under the heavy lock: `/impeccable critique` of the rule-set screen, layout check at five widths, real-API walkthrough as Celia (maker) and Leo (checker): draft, edit, submit, approve with a date (scheduled), approve without a date, rollback to v1 refused. Release the lock.
- Drift check, retro (propose-only), merge develop, archive on the branch, PR draft. No push.

## UI check result (wave 4, heavy lock taken and released)
- Walkthrough against the real API (own DB `whitebank_test_s9a_fixes`, API 4101, web 3101): Celia rolled back to v1 and was refused with the reason; she drafted v3 with a date typed as 09:00 in the tenant zone (shown as 9:00 AM Asia/Manila), saved, submitted; Leo saw the test-run panel, the approve dialog and approved: v3 Scheduled, v2 in force. No console errors other than the expected 422.
- Layout check at 375, 768, 1280, 1920, 2560 on `/rulesets`: no failures, also with the edit form open (no overflow, all targets 44 px).
- Critique (two isolated assessments): no P0. Fixed here: a draft with no limits now says why Save is off (found by the walkthrough); a refused action shows the field reason; the scheduled badge reads "Scheduled"; the approve dialog states its real outcome (now, or at the date); "Unsaved changes" and "Fix N fields to save" status line; empty-list message; form width capped; unique reject-hint ids.
- Not fixed, whole and listed as polish for a later slice (not requirements, so not in `docs/deferrals.md`): form as card with side panel at xl, currency unit on money inputs, message next to the acting row, test panel after Save, Submit blocked while dirty, remove-limit control, constant Details label, rollback wording, "Seeded" byline.
