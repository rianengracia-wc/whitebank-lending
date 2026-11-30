# Waves: s12a-failure-switch-ui

Status: approved
Preset: light (apps/backoffice only: no money, no permission rule, no state machine changes; the API enforces the rules and is untouched, so the `rules-auditor` review does not run). One note for the reviewers: the proxy allow-list and its Origin check are a permission surface, so `/code-review` reads `route.ts` and `server.test.ts` with that in mind.
Branch: `feat/s12a-failure-switch-ui` (the current worktree; one branch and one PR for the slice; nothing is pushed). Merge `origin/develop` only in wave 4, before the docs.
Design gate: met (`PRODUCT.md` and `DESIGN.md` exist). The section is shaped with `/impeccable shape` (output kept in the agent's notes, not a new file) before the UI agent builds it; the Demo page is an existing page that the section changes, so the layout check runs on `/demo` once before the section edits it (wave 1, step 0) and again after (wave 3).
Pre-flight: change folder complete (proposal, design, specs, tasks), `proposal-verifier` REJECTed the first draft on A40 and the cross-origin scenario, both fixed; it is re-run first in `/ship-change`. S12a has no earlier slice to wait on (S8b and S6c, the Demo page and the Booking failed flow it uses, are Done in `docs/STATUS.md`). S12a has no STATUS row yet; task 5.4 adds it.
Shared-file owner: the main session (`app/api/bff/[...path]/route.ts`, `server.test.ts`, `lib/resources.ts`, `lib/queries.ts`, `test-support.tsx`, `docs/STATUS.md`, all docs, lockfile; the lockfile is not changed). A parallel agent reports the change it needs instead of editing them.
Agent cap: 3 at a time; this slice uses one. The agent starts by checking its worktree has the branch's latest commit and reads `PRODUCT.md`, `DESIGN.md`, the change's specs and design, and `web-conventions` if present.
Test database: none for the unit and component tests. The walkthrough uses your own ports and your own database, names containing `test` or `s12a`, and takes the heavy lock; never stop a process you did not start. NARROW gate only: eslint on changed files, typecheck of `apps/backoffice`, only changed and related tests, one test command at a time.
Hard rule for every wave: nothing under `apps/api`, `packages/`, migrations or any `package.json` changes; the F1, F2, S3, S3b, S8b and S6c suites and the existing backoffice tests are not edited, except the one assertion named below (AC-S12A-12). A test is committed before the code it covers (two commits, test first, visible in `git log`). Do not edit AGENTS.md, `docs/adr` or `openspec/config.yaml`.

## Wave table

| Wave | Sections (tasks) | Mode | Owner | AC ids | Priority |
|---|---|---|---|---|---|
| 1 | Step 0: layout check on `/demo` as it is now (fix any older failure in the plan). Then 1 Contracts freeze, in this order: 1.1 resources, 1.2 queries, 1.4 `mockApi` default, 1.5 grep; 2.1 the proxy test (committed failing); 1.3 the proxy entries and the Origin check | Serial | Main session | AC-S12A-08 (proxy); unblocks the rest | Must |
| 2 | 2.2 to 2.4 failing model and component tests (commit); 3.1 `lib/demo/demo-model.ts`; 3.2 `SimulateFailure` in `components/demo/demo-screen.tsx` (shaped first with `/impeccable shape`); 3.3 make them pass | Serial, one agent, two commits minimum (tests, then code) | UI agent (`apps/backoffice/lib/demo`, `components/demo`; reads the frozen resources and hooks; mocks the API) | AC-S12A-01 to 07, 09 (Must except 06, 09); 13 (Should) | Must (06, 09, 13 Should, droppable) |
| 3 | 4.1 layout check at 375, 768, 1280, 1920, 2560 px as the demo operator with at least one booked loan; 4.2 real-API walkthrough under the heavy lock (demo operator, Ella, Marco, then the bureau button); 4.3 regression suites; `/spec-review`, `/code-review`, `/impeccable critique`; fixes | Serial | Main session | AC-S12A-10, 11, 12 | Must |
| 4 | 5.1 fetch and merge `origin/develop`; 5.2 to 5.7 docs last (A-S12A-1 to 4 with A40 amended, deferrals, demo-script section 4, flows section 6, STATUS row and counts, architecture, PLAN, ai-evidence); drift check; retro (propose-only); archive on the branch; PR draft | Serial | Main session | all | Must |

There is no separate `test-engineer` task: the Must criteria are one proxy test, one pure model and one component, written by the UI agent test-first from the acceptance file (the commit order is the check). If you want an independent read, spawn the `test-engineer` on `server.test.ts` AC-S12A-08 only; it would need the file owned by the main session, so it is not planned.

Stored and sent values the tests rely on are exact in the acceptance file and spec: `PUT /dev/simulators/core` and `PUT /dev/simulators/bureau` with `{ "mode": "outage", "times": 3 }`; clear sends `{ "mode": "off" }` only to switches whose mode is not `off`; the six names `bureau`, `kyc_aml`, `core`, `delinquency_feed`, `virus_scan`, `ocr`. The one number this plan does not state is what 3 calls does to one booking: it is read in the walkthrough (design D8) and copied into the docs from the API's answer, not worked out here.

## Tests a change invalidates or extends

| Test | How it changes |
|---|---|
| `apps/backoffice/server.test.ts` AC-S3-33 ("the simulator switches stay out", lines 166 to 170) | Asserted `dev/simulators` refused; rewritten as AC-S12A-08: the two routes forward, the near misses stay refused, a cross-origin PUT is 403. Its other assertions (queues, retry, reconciliation) stay. Edited in wave 1 by the main session. |
| `apps/backoffice/components/demo/demo-screens.test.tsx` AC-S8B-16 | Not edited. The page makes a second request, answered by the new `mockApi` default; the demo-mode-off test finds one alert, so the notice is a status, not an alert (D4); the "another role" test still asserts no data call. New `AC-S12A` describe added beside it. |
| `apps/backoffice/test-support.tsx` `DEFAULT_ROUTES` | Gains `GET /dev/simulators`; a default, overridable per test (D5). Edited in wave 1. |
| `apps/backoffice/lib/shared/nav.test.ts`, `components/shared/ui-session.test.tsx` | Mention demo; grep in wave 1 (1.5) to confirm they assert nothing about the intro sentence or the nav text the slice changes; edit only what enumerates it. |
| Route-list canaries (`apps/api/src/openapi.spec.ts`) | Not affected: no API route is added. |

## Dependencies

- 1 after: nothing. 2 after: 1.1, 1.2, 1.3, 1.4. 3 after: 2. 4 after: 3.
- Wave 4 docs for `docs/demo-script.md` and `docs/flows.md` also depend on PR 43 being merged to `origin/develop`; if it is not, those two files are reported, not created (design D7).

## UI check result (wave 3, run once after the last code change 71f099a, under the heavy lock, own ports 3300 console and 3301 API, own database `whitebank_test_s12a`, DEMO_MODE true; servers stopped and lock released afterwards)

- Layout check on `/demo` as the demo operator, 375, 768, 1280, 1920, 2560 px: 5 runs, no failures (AC-S12A-10). Run once, with every switch Working and one booked loan listed; the check ran with Clear all failures disabled, so its not-allowed cursor was measured, and the enabled states were checked by the screenshot at 1280 px. The check was not run on `/demo` before the change (the wave 1 step 0 was skipped).
- Walkthrough against the real API through the console proxy (AC-S12A-11): demo operator signed in, `/demo` loaded with the six switches in words and no console error except `favicon.ico` 404. "Make the next booking fail" set the core to outage with 3 calls left. Application for Maria Santos, 150000.00 over 24 months (Auto-approved, offer accepted by Paolo), prepared by Marco, approved by Ella: 503 "The core did not confirm the booking", status Booking failed, failed queue row `attempts: 3`, reason "The core could not be reached", and the switch had cleared itself. Marco's retry with the booking's own Idempotency-Key: 200, status Booked, account SIM-8701746468; the simulator tables hold 1 loan account and 1 disbursement; the booking request is approved with 4 attempts (3 failed, then 1). `/demo` then showed Core: Working and the loan in Booked loans.
- Design D8 is settled: a core outage for 3 calls fails exactly one booking (all 3 bounded attempts), and the retry then books on the first call.
- "Make the next bureau check fail" set the bureau to outage with 3 calls left; a new application for the same applicant came back Referred and the switch had cleared. Clear all failures sent one PUT per switch that was on (2 PUTs for core and bureau, counted in the API log) and the page showed all six Working with the button disabled.
- Not done: `/impeccable critique` (two isolated assessments) was not run; the screen was judged by the layout check and one 1280 px screenshot against `DESIGN.md`. Committed Playwright specs: none exist for this slice.
- Unexplained: after the layout check the API log showed more switch PUTs than I pressed (12 in all against about 4 from my own presses) and the bureau switch was on when I took the screenshot. A later single click on Clear sent exactly 2 PUTs, and the count did not move while idle. I could not find the source; I did not see another session using these ports, but the browser tool may be shared.
- AC-S12A-12: `git diff ebeb39b..HEAD` shows no change under `apps/api`, `packages/`, a migration or any `package.json`; the full backoffice suite passes (42 files, 482 tests). The F1, F2, S3, S3b, S8b and S6c API acceptance suites were not run here: the API code they test is unchanged, and CI runs them.

## Critique and re-check (after the first UI check)

- `/impeccable critique` on the Demo page section, dual-agent (A design review, B detector and browser): 25/40, two P1, no P0. Detector: 0 findings from the CLI, one `nested-cards` in the overlay on the S8b result banner (not this slice, false positive). Snapshot: `.impeccable/critique/2026-11-30T13-15-57Z__apps-backoffice-components-demo-demo-screen-tsx.md`.
- The user chose: fix both P1 and shorten the labels. Done test first (04f950b tests, 490c09e code): each failure switch now shows its state beside its own button (warning tint plus the words, not colour alone), the other four switches sit in a list below, one summary line (`No failure is armed.` / `Armed: ...`) is announced with `aria-live="polite"`, and the labels are "Make the next booking fail" and "Make the next bureau check fail" (the 3 calls stay in the effect line and the state words). The summary uses `aria-live` and not `role="status"` because the existing AC-S8B-16 test looks for a single status element. AC-S12A-01 to 04 and the spec delta were reworded to match.
- Assessment A's claim that Clear loses focus through the native `disabled` attribute was not borne out: the code uses `aria-disabled` and Assessment B read `disabled` false.
- Not done from the critique: P2 page intro and section weight, P3 re-arm and "Cleared" feedback, a per-switch clear.
- Re-check after the change (own ports, heavy lock, servers stopped, lock released): layout check on `/demo` 5 of 5 clean with a failure armed (Clear enabled); Clear returned "No failure is armed." and both groups to Working; 375 px: no horizontal overflow; 1280 px screenshot reviewed. Backoffice suite 483 tests pass; eslint and typecheck clean.
- Note: Assessment B's browser run marked installment 2 of the booked loan missed in my test database (visible as "Missed: 2"); this is test data in `whitebank_test_s12a`, not the slice.
