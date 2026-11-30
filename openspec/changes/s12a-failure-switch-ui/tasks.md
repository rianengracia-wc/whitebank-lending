# Tasks

Conventions. Scenario names in `specs/` carry the AC id they serve; a test task covers every scenario of the listed AC ids, with the test named by that id, committed before the code it covers (two commits, test first; AGENTS.md step 11). Acceptance file: `docs/acceptance/s12a-failure-switch-ui.md`. Console only; narrow gate (`apps/backoffice` tests, typecheck and lint). No database needed for the unit and component tests; the walkthrough uses your own database and ports.

Shared files, owned by the main session only: root config, `pnpm-lock.yaml`, `docs/STATUS.md`. Not touched: anything under `apps/api`, `packages/`, migrations, any `package.json`, AGENTS.md, `docs/adr`, `openspec/config.yaml`. Do not push.

Parallel plan (for `/plan-change`): group 1 serial (main) -> group 2 (one UI agent, test first) -> group 3 checks (main) -> group 4 docs last (main, after merging `origin/develop`).

## 1. Contracts freeze

Owner: main session, serial. Folder: `apps/backoffice`.

- [x] 1.1 `lib/resources.ts`: `simulators()` and `setSimulator(name, body)` typed with `SimulatorStateDto`, `SimulatorState` and the existing set-simulator body type from `@whitebank/core/shared` (check the export name in `packages/core/src/shared`; `SetSimulatorBody` exists in `simulators.ts`).
- [x] 1.2 `lib/queries.ts`: the `simulators` key, `useSimulators()`, `useSetSimulator()`, `useClearSimulators()` (D3). Read `lib/providers.tsx` for the default `retry` and match `useBookedLoans`; a 403 must reach the screen without a retry delay.
- [x] 1.3 (after 2.1 is committed) `app/api/bff/[...path]/route.ts`: add `dev/simulators` to the GET regex and `dev/simulators/(bureau|kyc_aml|core|delinquency_feed|virus_scan|ocr)` to a PUT regex (D1) with one exact edit; check the result for a duplicate. Apply the Origin check to every method but GET (D2).
- [x] 1.4 `test-support.tsx`: add `'GET /dev/simulators'` (six switches off) to the `mockApi` defaults (D5).
- [x] 1.5 grep for any other test that enumerates the proxy routes or the Demo page text (`dev/simulators`, `used through the API`); change only what enumerates them.

## 2. Failing tests first (AC-S12A-01 to 09, 13)

Owner: UI agent. Each test file change is committed before the code it covers.

- [x] 2.1 `server.test.ts`: rewrite AC-S3-33's simulator assertions into AC-S12A-08: `GET dev/simulators` and `PUT dev/simulators/core` forward with the token and pass the body through; `GET dev/simulators/core`, `PUT dev/simulators`, `PUT dev/simulators/core/x`, `PUT dev/simulators/nope`, `POST` and `DELETE dev/simulators/core` are refused and `fetch` is not called; a cross-origin PUT is 403 (D2). Keep every other assertion of AC-S3-33 as it is. Commit it and see it fail; task 1.3 is committed after this one.
- [x] 2.2 `lib/demo/demo-model.test.ts`: `switchWords` (off, 3 calls, 1 call singular, until cleared, a non-outage mode), `switchRows` order and labels, `switchesToClear`, `isDemoModeOff`, `switchErrorMessage`, the two button definitions send mode outage and times 3 to core and bureau (AC-S12A-01 to 06).
- [x] 2.3 `components/demo/demo-screens.test.tsx`, a `describe('AC-S12A the Simulate a failure section')` using `renderAs` and `mockApi`: AC-S12A-01 (state in words, Simulated label), 02 and 03 (the one PUT with its exact body and the refreshed state; no other switch touched), 04 (two switches on, exactly two PUTs with mode off; all off, button disabled and no PUT), 05 (403 on the read: notice, no button, no PUT), 06 (a 403 PUT with a `detail` shows it in an alert and the read happens again), 07 (a non-operator role: the not-allowed text and no `/dev/simulators` call; extends the existing "another role" test, do not weaken it), 09 (a double press sends one request; buttons disabled while pending), 13 (the intro no longer says the switches are used through the API).
- [x] 2.4 Run the new tests, confirm they fail for the right reason, commit tests only.

## 3. Implementation (AC-S12A-01 to 09, 13)

Owner: UI agent, after 2. Components render only; no `fetch`, no endpoint path in a component.

- [x] 3.1 `lib/demo/demo-model.ts`: the pure functions of D3.
- [x] 3.2 `components/demo/demo-screen.tsx`: the `SimulateFailure` section in `DemoOperator`, above Booked loans; the demo-mode-off notice as `role="status"` (D4); each button with its one-line effect text, pointer, `not-allowed` when disabled, hover state, the amber focus ring, 44 px target (shared `Button`); the intro paragraph reworded (AC-S12A-13). Use the `impeccable` skill to shape it; restrained, banking-appropriate.
- [x] 3.3 Make the tests of group 2 pass; run the whole `apps/backoffice` suite, typecheck and lint.

## 4. Checks (AC-S12A-10, 11, 12)

Owner: main session.

- [x] 4.1 Layout check, `docs/ui-checks/layout-check.md`, route `/demo` as the demo operator, with the real API in demo mode, at 375, 768, 1280, 1920 and 2560 px; it must report no failure (AC-S12A-10). Seed at least one booked loan first (the Booked loans list must not be empty).
- [x] 4.2 Real-API walkthrough on your own ports and database (AC-S12A-11): demo operator presses "Make the next booking fail"; Ella books and lands in Booking failed (note the stored `attempts` and reason); Marco retries and the case books once (one loan account, one disbursement); the demo operator's section says Core: Working. Then the bureau button: a new application's bureau check fails and the case is Referred; Clear all failures. Record what the API returned and settle D8.
- [ ] 4.3 (backoffice suite and diff check done; API acceptance suites left to CI) Regression (AC-S12A-12): run the F1, F2, S3, S3b, S8b and S6c acceptance suites and the full backoffice suite unedited; `git diff origin/develop --stat` shows nothing under `apps/api`, `packages/` or a migration.

## 5. Docs, last

Owner: main session. Only after 1 to 4 are done and green. Do not edit AGENTS.md, `docs/adr` or `openspec/config.yaml`.

- [ ] 5.1 `git fetch origin` and merge `origin/develop`; resolve conflicts keeping both sides. If PR 43 is not merged, report that `docs/demo-script.md` and `docs/flows.md` cannot be edited yet (D7) and do tasks 5.2 to 5.6 only.
- [ ] 5.2 `docs/assumptions.md`: amend A40 (line 48): its last sentence "It has no switch screen: the switches are used through the API" is superseded by A-S12A-4 (the Demo page now has the failure buttons for core and bureau; the other switches stay API-only); keep the rest of A40. Add A-S12A-1 (3 calls, what it does to one booking and one bureau check, with the figures from 4.2), A-S12A-2 (clear sends off to every switch that is on), A-S12A-3 (no confirmation step), A-S12A-4 (supersedes the "no switch screen" sentence of A40). `docs/deferrals.md`: the three dropped items.
- [ ] 5.3 `docs/demo-script.md` section 4: the buttons instead of the `curl` line, with the walkthrough's real wording and numbers. `docs/flows.md` section 6: the same.
- [ ] 5.4 `docs/STATUS.md`: a row for S12a with the acceptance file and the test paths, and the Priority counts (add the file's 10 Must and 3 Should; recompute the totals from the table after the merge).
- [ ] 5.5 `docs/architecture.md`: the two proxy routes and the Demo page section (and fix the line that says the switches are only used through the API, if it says so; line 135 says "through `GET` and `PUT /dev/simulators`", which stays true). `docs/PLAN.md`: an S12a row.
- [ ] 5.6 `docs/ai-evidence.md`: a row with what was asked, what the proposal-verifier returned, the wrong premise (the allow-list entry did not exist), the walkthrough result and what was not checked.
- [ ] 5.7 Run `openspec validate s12a-failure-switch-ui` and the docs link checks the repo has; open nothing, push nothing.
