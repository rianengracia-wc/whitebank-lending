# Waves: s15a-booking-ui-fixes

Status: approved
Preset: full. The slice removes one action from one role (a permission), so the `rules-auditor` review runs with `spec-review` and `code-review`, all in fresh agents.
Branch: `feat/s15a-booking-ui-fixes` (the current worktree; one branch and one PR; nothing is pushed). Merge `origin/develop` before the docs wave and before the PR.
Design gate: met (`PRODUCT.md` and `DESIGN.md` exist). No new screen or layout: two rows change their text and one button disappears for one role, so `/impeccable shape` is not needed; the critique and layout check run in wave 4.
Pre-flight: change folder complete; acceptance file `docs/acceptance/s15a-booking-ui-fixes.md` written; the previous slice (S14a) is Done in `docs/STATUS.md`. `proposal-verifier` REJECTED the first version (console-only hiding broke ADR-003 R4); this version changes the role instead, and the verifier runs again at the start of `/ship-change`.
Shared-file owner: the main session: `packages/core` (`roles.ts`, `roles.spec.ts`), `packages/base/src/booking/booking.controller.ts`, `docs/**`, `package.json`, the lockfile. No new route, DTO, migration or seed (no `seed.spec.ts` change).
Agent cap: 3 at a time (this plan uses 2). Each agent starts by checking its worktree has the branch's latest commit and reads `PRODUCT.md`, `DESIGN.md` and the change's specs and design.
Test database: the API specs use their own database `whitebank_test_s15a` (name contains `test`); NARROW gate only.
Hard rule: every existing test is unedited and green except exactly the six named in design.md "Existing tests", edited by setup only (AC-S15A-25). Failing tests are written before the code they test (UI: two commits, test first).

## Wave table

| Wave | Sections (tasks) | Mode | Owner | AC ids | Priority |
|---|---|---|---|---|---|
| 1 | 1.0 grep for any other Ella-prepare setup; 1.6 `roles.spec.ts` and 2.1 `roles.ts` (the shared contract: who may prepare; with the `@Roles` decorator in `booking.controller.ts`, a shared wiring file owned by the main session), tests first in their own commit; baseline layout check on `/applications` and `/booking` (task 3.1) | Serial | Main session | AC-S15A-10, unblocks 2 | Must |
| 2 | 1.1 to 1.5 console tests first (commit 1), then 2.2 to 2.4 code (commit 2): `components/applications/applications-list.tsx`, `components/booking/booking-queue.tsx`, `components/case/booking-failed-panel.tsx` and the test files named in 1.1 to 1.5 (`case-model.ts` itself does not change) | Parallel | Agent A (`apps/backoffice` only) | AC-S15A-01 to 06, 08, 13, 14 | Must |
| 2 | 1.7 `prepare-roles.acceptance.spec.ts` and 1.8 `list-offer.acceptance.spec.ts` (new files), 1.9 setup-only edits to the four API specs, from the acceptance file and the frozen `ApplicationDto`, never from the implementation | Parallel | `test-engineer` (test files only; own database) | AC-S15A-11, 12 (Must), 07 (Should, droppable) | Must |
| 3 | Merge Agent A and the test-engineer; narrow gate (task 2.5); the `grep`s of 2.4; `git diff --name-status` shows only the six named test edits; Must criteria check | Serial | Main session | AC-S15A-08, 15, 25 | Must |
| 4 | `/ship-change` reviews (`spec-review`, `rules-auditor`, `code-review`); `/impeccable critique` of the two rows; real-API walkthrough as paolo, marco and ella, the direct API refusal, and the layout check at 375, 768, 1280, 1920, 2560 px (tasks 3.2 to 3.4), own servers and database on free ports | Serial | Main session | AC-S15A-20 to 22 | Must (22 Should) |
| 5 | Docs, last: merge `origin/develop`, re-run the narrow gate, then assumptions (A27 superseded, A-S15A-1, A-S15A-2), READMEs, demo script, STATUS, PLAN, architecture, ai-evidence (tasks 4.1 to 4.5); retro, drift check, archive, PR draft (not pushed) | Serial | Main session | AC-S15A-23, 24 | Must |

Routes each UI section calls: `GET /applications` (and `?status=` per booking-queue group), `POST /applications/{id}/accept-offer`, `/booking`, `/booking/approve`, `POST .../booking/retry`; all already on the BFF allow-list and covered by `server.test.ts`, so no allow-list change.

## Dependencies

- 2 after: 1. 3 after: 2. 4 after: 3. 5 after: 4. The four setup-only edits (1.9) must land with `roles.ts` in wave 1 or the suite is red in between: the test-engineer's edits are merged before 2.1 is committed, or in the same commit.
- Cut if time runs short: the API contract guard (AC-S15A-07) and the direct refusal in the walkthrough (AC-S15A-22). Never cut: the rows (02 to 05), the permission and its tests (10 to 12), the layout check and walkthrough (20, 21).

## Tests a change invalidates or extends

- **Invalidated, six** (the supervisor can no longer prepare: same-user refusals are set up with a stored preparer, and the permission tables change): `roles.spec.ts` line 88; `s8b-independent/demo.s8b.spec.ts` line 179 (AC-S8B-18 exact table); `booking.acceptance.spec.ts` line 101 (AC-F1-21); `booking.spec.ts` line 102 (AC-F1-21); `f2/counter-offer.acceptance.spec.ts` line 68 (AC-F2-20); `approvals/offer-booking.spec.ts` line 60 (AC-F2-20). Assertion lines stay as they are. `booking-failure.spec.ts` line 241 (AC-S3-22) already stores the preparer by SQL.
- **Enumerate what is extended:** tests that count Prepare or Approve buttons: `ui-screens.test.tsx` lines 205, 272, 295 and `booking-paging.test.tsx` line 70 (all as `loan_ops`; loan ops keeps its button). `consent.spec.ts` lists `prepare_booking` as a consent-blocked action, which does not depend on who holds it. `roles.spec.ts` is the role canary and is changed on purpose. Wave 1 greps for any other test that has the supervisor prepare.
- **Parallel-agent shared files:** `case-model.test.ts` is touched only by Agent A; `roles.spec.ts` only by the main session.
