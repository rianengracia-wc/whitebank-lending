# Waves: s10b-consent-management

Status: approved
Preset: full (the change touches permissions, `grant_consent` and `revoke_consent`, the Compliance-only `GET /consent-records`, and a consent state that gates six actions, so the `rules-auditor` review runs).
Branch: `feat/s10b-consent-management` (the current worktree; one branch and one PR for the slice, archive on this branch before the PR; nothing is pushed).
Design gate: met (`PRODUCT.md` and `DESIGN.md` exist). The screens are built, so `screens.md` describes them for the user to confirm before the critique (wave 5).
Pre-flight: change folder complete; `proposal-verifier` APPROVE (second pass, after the access-control and case-history MODIFIED deltas); S10a is merged and Done in `docs/STATUS.md`; rebased on develop (`f37828a`); the s10b entry with migrations `1764004000000-1764004999999` exists in `openspec/slices.json`.
Starting point: the code was applied directly and committed as `0d34b7a`. It is kept and counts as waves 1 to 3 done; nothing in it is rebuilt. This plan covers only the remaining gates.
Shared-file owner: the main session (`app.module.ts`, `package.json` files and the lockfile, `packages/core/src/shared/*`, `packages/contracts/src/*`, the proxy allow-list, `lib/resources.ts` and `lib/queries.ts` route entries, `docs/STATUS.md`, `docs/ROADMAP.md`, `docs/deferrals.md`, the migration). A parallel agent reports the change it needs instead of editing them.
Agent cap: 3 at a time. Every agent starts by checking its worktree has the branch's latest commit, reads `PRODUCT.md`, `DESIGN.md`, the change's specs and design, and loads `nestjs-conventions` or `web-conventions`.
Ports and databases: own ports only (API 4300, console 4301; check `netstat` first) and one throwaway database per agent with `test` in its name (`whitebank_s10b_test` is the main session's, `whitebank_s10b_test_b` the test-engineer's, `whitebank_s10b_walk` the walkthrough). Never stop a process this slice did not start.
Memory: the machine ran short during the full run, so gates run in chunks (api outside `acceptance`, F1 and F2, S3, s10a and s10b, base, core, backoffice), one at a time, never two suites on one database.
Hard rule for every wave: the existing F1, F2, F6 and S3 acceptance suites are not edited and must stay green (AC-S10B-22).
PR note: `packages/base/src/schema.spec.ts` now undoes `ds.migrations.length` migrations; say so in the PR so the other slices reuse it.
Deadline: feature cutoff Monday 30 November, 6 PM.

## Wave table

| Wave | Sections (tasks) | Mode | Owner | AC ids | Priority |
|---|---|---|---|---|---|
| 1 to 3 | Contracts freeze, schema and seed, backend rules and routes, the staff screens, own tests, docs (tasks 1.1 to 6.2, all ticked) | Serial, done | Main session | AC-S10B-01 to 29 | Done in `0d34b7a` |
| 4 | Independent tests | Parallel | `test-engineer` (test files only in `apps/api/src/acceptance/s10b-independent/`, from `docs/acceptance/s10b-consent-management.md`, the specs and the frozen contracts in `packages/core/src/shared/consent.ts` and `requests.ts`, never from `packages/base/src/consents`) | AC-S10B-01 to 16, 18 to 21, 26 to 28 (Must) | Must |
| 4 | Write `screens.md` for the built screens (case Consent section, the revoke and grant dialogs, the blocked-actions notice, Compliance consent records), with the API routes each calls | Serial, alongside, with the user | Main session | AC-S10B-23 to 25, 29 | Must |
| 5 | Reports by fresh agents: `/spec-review`, `rules-auditor`, `/code-review` (each reads the diff `f37828a..0d34b7a` and the change folder, none sees this session's reasoning) | Parallel (3 agents, read-only) | Fresh agents | all | Must |
| 5 | `/impeccable critique` of the two screens once the user has confirmed `screens.md`, P0 and P1 fixed | Serial, after the user's confirmation | Main session | AC-S10B-23 to 25, 29 | Must (P0, P1); P2 droppable |
| 6 | Fix every gap: the independent-test failures, then the review findings, then the critique P0 and P1 (the tests the main session wrote stay; the independent tests are in addition) | Serial | Main session | as failing | Must |
| 6 | Real-API walkthrough on own ports, fresh migrate and seed: loan officer (view, grant, revoke, re-grant, the six refusals), approver (recommended case, blocked approve, decline allowed), loan ops and supervisor (blocked prepare, approve, retry), Compliance (consent records, filters, read-only 403), the refusal as demo operator | Serial | Main session | AC-S10B-03 to 29 | Must |
| 6 | Layout check at 375, 768, 1280, 1920 and 2560 px on the case page and `/compliance`, rerun after the fixes | Serial | Main session | AC-S10B-25, 29 | Should |
| 7 | Scoped gate per wave, then the full cache-bypassed gate (chunked), drift check (specs, design, acceptance, assumptions, ROADMAP and STATUS against the code), retro proposals (propose only, no rule files edited), `ship-state.md`, archive on this branch, PR draft (not pushed) | Serial | Main session | all | Must |

Wave 4 holds the test-engineer and the screens write-up on disjoint files. The independent tests are run against `0d34b7a` and every failure is reported as a gap, not patched in the test. Wave 5 reviewers start only after wave 4's tests have run, so they see the test results.

## Dependencies

- 4 after: nothing (the code exists). 5 (reports) after: 4's test run. 5 (critique) after: the user's confirmation of `screens.md`. 6 after: 4 and 5. 7 after: 6.
- Gates that need the user stay with the user: approving this `waves.md`, confirming `screens.md`, and the push and PR.
- Cuts if time runs short, in this order: the critique's P2 items, AC-S10B-25's responsive polish, AC-S10B-17 (the concurrency test, a Should), the layout-check rerun. Never cut: the independent tests, the `rules-auditor` review, AC-S10B-22 (F1, F2, F6 and S3 stay green and unedited), the real-API walkthrough as the refusing roles.

## Risks

- The independent tests may find the spec and the code disagree on a stored or returned value. The acceptance file names the shapes (the five consents, the 200-row cap, status words), and where it does not, fix the criterion first; no test guesses.
- Reviewers may flag the quiet consents-load message (a status, not an alert) as inconsistent with the history panel. It was chosen to keep the existing F1 UI test AC-F1-30 unedited; keep it unless the critique says otherwise.
- Memory pressure can kill a long run; the chunked gate is the answer, not retrying the same full command.
- The shared files (`roles.ts`, `entities.ts`, `seed-data.ts`, `app.module.ts`, `openapi.spec.ts`, `schema.spec.ts`, `case-view.tsx`, the BFF `route.ts`) may conflict with s9a, s5a, s8a and s2b at merge; rebase on develop before the PR draft and keep edits to this slice's own lines.
- The terms-not-revocable rule (A53) is an assumption for a legal reviewer; it is not blocking.

## UI check result (ship-change step 5)

- `/impeccable critique` (two isolated assessments, A design review and B detector plus browser evidence): 27/40, 0 P0, 2 P1, 3 P2, 1 P3. P1 fixed: the F1 summary no longer contradicts the consent list (hidden once any consent was changed), and the revoke dialog now names the six blocked actions and no longer says "cannot be undone" (@ 76154d5). Cheap P2 fixed: repeated status word dropped, nothing under "Not given", Revoke and Grant share one minimum width, a revoked row has a red left border. Not changed: the dialog opens focused on Cancel, not the reason (a shared `ConfirmDialog` change in `packages/ui`), and the Compliance list has no filter reset and spreads wide at 1920 px (P3). Detector: 0 findings in both files; one `straggler` on Joel's case page was not traced to a consent element.
- Layout check (`docs/ui-checks/layout-check.md`) on the case page and `/compliance` at 375, 768, 1280, 1920 and 2560 px, on the final merged build (@ 8f7b141): 0 failures.
- Real-API walkthrough (fresh migrate and seed on a throwaway database, API on 4300 and console on 4301, started after a full build, both stopped after): loan officer revoked credit check through the real dialog, saw the effect line and the notice, was refused on accept offer with the API message, re-granted, and the offer was accepted; loan ops was refused on prepare while data processing was revoked and succeeded after the re-grant; the supervisor was refused on approve while credit check was revoked and booked the loan after the re-grant; the approver was refused on approve with decline still offered; Compliance saw 7 records, the revoked filter showed Joel's credit check with its reason, the marketing filter showed 1, no sideways scroll at 375 or 1920; the demo operator got 403 on all four consent routes and was not offered the list. No console errors beyond the intended 409 and 403 responses and the login page's favicon 404.
- Not exercised in the browser: Compliance opening an ordinary case (the API tests cover the 403, and the page shows the refusal), the consents load-failure message (covered by a component test).

### Follow-up after the UI gate (@ ee5b8c8)

The two open items were fixed at the user's request: the revoke dialog now focuses the reason field (an optional `initialFocusId` on the shared `ConfirmDialog`, additive: every other dialog still opens on Cancel, with a `packages/ui` test) and the Compliance consent list has a "Clear filters" button while a filter is set. Both are described as scenarios in `staff-workspace`. Re-checked on a fresh production build against the real API on own ports: focus lands in the reason field; the button is absent without a filter, 44 px high with a pointer cursor and no sideways scroll at 375, 768, 1280, 1920 and 2560 px, and resets both filters; the layout check reports 0 failures on the case page and `/compliance`. The last P3 was fixed too: the Compliance list rows are now aligned columns under a header row (Applicant, Consent, Last change) from 1024 px up, and stack on a phone; checked at 375, 768, 1280, 1920 and 2560 px (columns line up with the header and across rows, content fills the column, no overflow, 0 layout failures) and by eye at 1920 px. No P0 to P3 finding is open.
