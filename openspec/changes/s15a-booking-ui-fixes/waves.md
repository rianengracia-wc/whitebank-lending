# Waves: s15a-booking-ui-fixes

Status: approved
Preset: light. Console only; no money rule, state machine or API permission changes (the API still lets the supervisor prepare, hiding the button is cosmetic per ADR-003), so the `rules-auditor` review is not run. `spec-review` and `code-review` run in fresh agents as in `/ship-change`. Adjust to `full` if you want the audit anyway.
Branch: `feat/s15a-booking-ui-fixes` (the current worktree; one branch and one PR; nothing is pushed). Merge `origin/develop` before the docs wave and before the PR.
Design gate: met (`PRODUCT.md` and `DESIGN.md` exist). No new screen or layout: two rows change their text and one button disappears, so `/impeccable shape` is not needed; the critique and layout check run in wave 4.
Pre-flight: change folder complete and `openspec validate` clean; acceptance file `docs/acceptance/s15a-booking-ui-fixes.md` written; the previous slice (S14a) is Done in `docs/STATUS.md`. `proposal-verifier` runs at the start of `/ship-change`.
Shared-file owner: the main session: `lib/resources.ts`, `lib/queries.ts`, `test-support.tsx`, `package.json`, lockfile, `docs/**`. This slice needs none of the code ones: no new route, no DTO, no migration, no seed data (so no `seed.spec.ts` change).
Agent cap: 3 at a time (this plan uses 2). Each agent starts by checking its worktree has the branch's latest commit and reads `PRODUCT.md`, `DESIGN.md`, the change's specs and design.
Test database: the API spec of wave 2 uses its own database `whitebank_test_s15a` (name contains `test`); NARROW gate only (eslint on changed files, typecheck of affected packages, changed and related tests, one test command at a time).
Hard rule for every wave: every existing acceptance suite (F1, F2, F6, S2 to S14) and every existing component and `lib` test is not edited and stays green (AC-S15A-14, 25). Failing tests are written before the code they test (UI: two commits, test first, AGENTS.md rule 11).

## Wave table

| Wave | Sections (tasks) | Mode | Owner | AC ids | Priority |
|---|---|---|---|---|---|
| 1 | Contracts freeze: nothing to freeze (no DTO, port, route or migration; `GET /applications` already carries `offer`, design decision 1). Main session confirms it with a grep, then runs the layout check on `/applications` and `/booking` before they are edited so an older failure is fixed first (task 3.3, baseline) | Serial | Main session | unblocks 2 | Must |
| 2 | 1.1 to 1.5 and 1.7 console tests first (commit 1), then 2.1 to 2.6 code (commit 2): `lib/shared/case-model.ts` (+ test), `components/shared/case-actions.tsx`, `components/applications/applications-list.tsx`, `components/booking/booking-queue.tsx`, `components/case/booking-failed-panel.tsx` and the test files named in 1.1 to 1.5 | Parallel | Agent A (`apps/backoffice` only; one agent because the five files and `case-model.test.ts` are shared by both fixes) | AC-S15A-01 to 06, 08, 10 to 13 | Must |
| 2 | 1.6 API contract guard `apps/api/src/acceptance/s15a/list-offer.acceptance.spec.ts` (new file, read-only), from the acceptance file and the frozen `ApplicationDto`, never from the implementation | Parallel | `test-engineer` (test files only; own database) | AC-S15A-07 | Should (droppable) |
| 3 | Merge Agent A and the test-engineer; whole backoffice suite, lint, typecheck, the new API spec, `git diff --name-status` shows no modified existing test file; `grep` for a second copy of `offer ??` and for `parseFloat`/`Number(` on amounts (tasks 2.5, 2.6) | Serial | Main session | AC-S15A-08, 14, 25 | Must |
| 4 | `/impeccable critique` of the two rows; layout check on `/booking` and `/applications` at 375, 768, 1280, 1920, 2560 px with the counter-offer case present; real-API walkthrough as paolo, marco and ella (tasks 3.1 to 3.3, direct API call for the maker-checker refusal, task 3.2), with its own API, console and database on free ports | Serial | Main session (`/ship-change` UI check) | AC-S15A-20 to 22 | Must (22 Should) |
| 5 | Docs, last: merge `origin/develop`, re-run the suite, then A-S15A-1 and the A27 pointer, `docs/demo-script.md`, `docs/STATUS.md` rows and counts, `docs/PLAN.md`, `docs/architecture.md`, `docs/ai-evidence.md` (tasks 4.1 to 4.5); retro, drift check, archive, PR draft (not pushed) | Serial | Main session | AC-S15A-23, 24 | Must |

Routes each UI section calls: `GET /applications` (and `?status=` per booking-queue group), `POST /applications/{id}/accept-offer`, `/booking`, `/booking/approve`, `POST .../booking/retry`; all already on the BFF allow-list and covered by `server.test.ts`, so no allow-list or `server.test.ts` change.

## Dependencies

- 2 after: 1. 3 after: 2. 4 after: 3. 5 after: 4.
- Cut if time runs short: the API contract guard (AC-S15A-07) and the maker-checker direct call (AC-S15A-22). Never cut: the rows (02 to 05), the supervisor button (10 to 13), the layout check and walkthrough (20, 21).

## Tests a change invalidates or extends

- **Invalidated:** none. Read in the design: no existing console test asserts that the supervisor sees Prepare booking, and no existing row test has an application with an offer (`test-support.tsx` `application()` has `offer: null`), so no existing expectation changes.
- **Enumerate what is extended:** greps for tests that count Prepare or Approve buttons: `ui-screens.test.tsx` lines 205, 272, 295 and `booking-paging.test.tsx` line 70 (all as `loan_ops`, a single `getByRole('button', { name: 'Prepare booking' })`); loan ops keeps its button, so they stay green. `case-model.test.ts` `nextAction` cases for the supervisor are on Pending booking approval and Booked only. The role canary `roles.spec.ts` line 88 is not touched. Agent A re-runs these four files first.
- **Parallel-agent shared files:** `case-model.test.ts` is touched only by Agent A. `ui-screens.test.tsx` gains tests at the end of its describes, never edited in place.
