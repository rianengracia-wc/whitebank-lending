# Waves: s3-hardening

Status: approved
Preset: full (the change touches money, permissions and a state machine, so the `rules-auditor` review runs).
Branch: `feat/s3-hardening` (one branch and one PR for the slice; the archive happens on this branch before the PR).
Design gate: met (`PRODUCT.md`, `DESIGN.md`, `.impeccable/design.json` exist). Screens are shaped in task 7.0 before wave 4.
Pre-flight: change folder complete and `proposal-verifier` APPROVE; every S2 row in `docs/STATUS.md` is Done.
Shared-file owner: the main session (migrations, module wiring `app.module.ts`, `package.json` files and the lockfile, `.env.example`, `packages/core/src/shared/*`, `packages/contracts/src/*`, the proxy allow-list, `lib/resources.ts` and `lib/queries.ts` route entries, `lib/nav.ts`, the shared case page, `docs/`). A parallel agent reports the change it needs.
Agent cap: 3 at a time. Every agent starts by checking that its worktree contains the feature branch's latest commit, reads `PRODUCT.md`, `DESIGN.md`, the change's specs and design, and loads `nestjs-conventions` or `web-conventions`.
Test databases: one throwaway database per agent (`whitebank_test_<letter>`), names containing `test`; DB test tasks run one at a time in the main session gates. Migration timestamps only in `1764001000000` to `1764001999999` (one migration, main session).

## Wave table

| Wave | Sections (tasks) | Mode | Owner | AC ids | Priority |
|---|---|---|---|---|---|
| 1 | 1 Contracts freeze (1.1 to 1.8) | Serial | Main session | none directly; unblocks all | Must |
| 2 | 2 Integration and simulators (2.1 to 2.5) | Parallel | Agent A | AC-S3-05, 06, 07, 24, 29, 30 | Should (all) |
| 2 | 3 Decisioning and intake (3.1 to 3.4) | Parallel | Agent B | AC-S3-01, 02, 03, 04 (unit level, fake ports) | Must |
| 2 | 6 Independent tests (6.1 to 6.4) | Parallel | `test-engineer` | AC-S3-21, 25, 26 (Must); 27, 28, 23, 24, 18 | Must (27, 28, 23, 24, 18 Should) |
| 2 | 7.0 Shape the four screens | Serial, alongside, with the user | Main session | AC-S3-33 (UX) | Should |
| 3 | 3 Decisioning acceptance (3.5) | Parallel | Agent B (after wave 2 merges) | AC-S3-01, 02, 03, 04 (Must); 05 to 09 | Must (05 to 09 Should) |
| 3 | 4 Compliance (4.1, 4.2, 4.5) | Parallel | Agent C (after wave 1) | AC-S3-16 (Must), 18, 19, 20 | Must (18, 19, 20 Should) |
| 3 | 5 Booking failure and safe retry (5.1 to 5.5) | Parallel | Agent D (after wave 2, section 2) | AC-S3-10, 11, 12, 21, 26 (Must); 13, 14, 15, 22, 23 | Must (13, 14, 15, 22, 23 Should) |
| 3 | 7.1 Pure functions, navigation | Serial, alongside, main | Main session | AC-S3-33 | Should |
| 3b | 4.1 call in `record`, 4.3 redaction wiring, 4.4 `assertWritable` calls | Serial, main, after wave 3 merges | Main session | AC-S3-16, 17, 18, 19 | Must (17 to 19 Should) |
| 4 | 7.2 Booking failed screens | Parallel | Agent F (after 5, 7.0, 7.1) | AC-S3-33 | Should (droppable) |
| 4 | 7.3 Compliance screens | Parallel | Agent G (after 3b, 7.0, 7.1) | AC-S3-33 | Should (droppable) |
| 5 | 8 Integration, timing, reviews, delivery (8.1 to 8.6) | Serial | Main session | all; 31, 32 | Must (31, 32 Should) |

Wave 3 holds three agents (B, C, D) with disjoint folders; the main session works 7.1 alongside. The independent tests (6) run in wave 2 against the frozen routes and fail until their section lands; they are held unmerged until wave 3 is merged, so the gate stays green, then merged in wave 3b.

## Sections: folders, dependencies, tests

- **1 Contracts freeze.** Folders: `packages/contracts`, `packages/core`, `packages/base` entities, migration, seeds, module skeletons (integration, switches store, dev, compliance, booking signatures), test helpers, `apps/api` wiring and route list test, `apps/backoffice` resources, queries and proxy, `.env.example`, `docs/` (A40 to A45, ADR-006). After: nothing. Tests: validators, action table, redaction function, migration revert, seed idempotence, exact route list, proxy tests. Gate: `pnpm lint`, `typecheck`, `test`, `build`.
- **2 Integration and simulators (agent A).** Folders: `packages/base/src/integration`, `packages/base/src/simulators` (adapters, personas, conformance), `packages/base/src/dev`. After: 1. Tests: Jest unit tests, supertest for the dev endpoint, the three conformance suites.
- **3 Decisioning and intake (agent B).** Folders: `packages/base/src/decisioning` (including `service`), `packages/base/src/applications`, `packages/base/src/referral`, `packages/base/src/history` (outage and retry entry shapes only). After: 1 for 3.1 to 3.4 (against fake ports); 3.5 after section 2 is merged. Tests: Jest; supertest against the real database in 3.5.
- **4 Compliance (agent C).** Folders: `packages/base/src/compliance` only. After: 1. C delivers `ComplianceService.escalate(m, app, record)`, the queue, the detail and `assertWritable`; the one call inside `DecisionService.record` (B's folder) and the redaction wiring in `applications` (B's folder) are made by the main session in wave 3b, after B has merged, as the tasks say. Tests: Jest with supertest against the real database, using the escalated-case fixture from 1.6.
- **5 Booking failure and safe retry (agent D).** Folders: `packages/base/src/booking`, `packages/base/src/history` (booking entry shapes only; the history folder is shared with B, so D adds its shapes in `booking` and reports a history change it needs). After: 1 and section 2 (the core modes). `assertWritable` calls come in 3b, so D does not wait for C. Tests: Jest with supertest; the concurrent retry uses real transactions on one Postgres.
- **6 Independent tests.** Folder: `apps/api/src/acceptance/s3` only. After: 1 (the acceptance file and the frozen contracts). Runs against the merged build at the end of wave 3.
- **7 Backoffice.** 7.0 and 7.1 main session. 7.2 agent F: `apps/backoffice/app/booking-failed`, `components/booking-failed-*`, the failed-case panel. 7.3 agent G: `apps/backoffice/app/compliance`, `components/compliance-*`, the read-only case view. Routes called (each already has its proxy allow-list entry from task 1.7): F `GET /queues/booking-failed`, `GET /applications/:id`, `.../loan`, `.../history`, `POST .../booking/retry`; G `GET /queues/compliance`, `GET /applications/:id`, `.../decision`, `.../history`, `GET .../compliance`. After: 7.0, 7.1 and, for F, wave 3 section 5; for G, wave 3b. Tests: Vitest with typed fixtures; each screen passes the layout check in wave 5.
- **8 Integration and delivery.** Main session: merge, route list and allow-list exactness, the Maria, Joel, Ramon and booking-failure journeys, criteria check against `docs/acceptance/s3-hardening.md`, timing assertions, real-API walkthrough in demo mode as every role, layout check at 390 and 1280 px (and the five S2 widths), `/impeccable critique`, CI-parity fresh clone, the three reviews, drift check, retro, archive on this branch, PR draft.

## Conflicts resolved in the plan

- Compliance's escalation write belongs inside `DecisionService.record`, and its redaction applies to `applications` reads. Both folders are agent B's, so C only delivers its service and the main session wires it in wave 3b.
- Sections 3 and 5 both write history entries. Section 3 owns `history`; D reports a change it needs there instead of editing it.
- The existing test `apps/api/src/acceptance/decisioning.acceptance.spec.ts` (sanctions persona read as a loan officer) is adapted in the main session in wave 3b (task 4.3), not by an agent.
- Agents F and G both need the shared case page and navigation; the main session edits those in 7.1 and in 3b, and F and G add their own files only.

## Gates and decisions for the user

- Proposal gate: met (`proposal-verifier` APPROVE on the third run).
- Open decisions from `design.md` (A41 supervisor cannot retry; A40 demo operator is a role): answer before wave 1 if you can; the defaults are the recommended ones.
- Task 7.0 needs you: you approve the screen briefs before wave 4. If you cannot be present, the briefs follow `DESIGN.md`, the S2 `screens.md` and this change's specs, and I record that.
- UI check gate (wave 5): you are asked after the critique and the real-API walkthrough.
- PR draft gate: I show the PR body; you push, open and merge.

## Droppable (Should) and the cut order if time runs short

Never cut: AC-S3-01 to 04 (the bureau-outage-to-referral test), AC-S3-10 to 12 (the safe-retry test), and the other Musts 16, 21, 25, 26 with their tests. Cut order, last in their groups: first the layout check and screens' polish (AC-S3-33 UI work 7.2, 7.3), then the timing assertions (AC-S3-31, 32), the conformance suites (AC-S3-30), the extra invalid-input tests (AC-S3-27, 28, 29), then the F6 extras (AC-S3-17 to 20), then the retry extras (AC-S3-13, 14, 15, 22, 23) and the transient-failure tests (AC-S3-05 to 09). `docs/PLAN.md` gives the same order: e2e, S3 extras (F6 decline, extra invalid-input tests), polish.

## Time estimate (rough, with the three-agent cap)

Wave 1 about 2 hours, wave 2 about 1.5, wave 3 about 2, wave 3b about 1, wave 4 about 1.5, wave 5 about 2. About ten hours of work against the Monday S3 time box in `docs/PLAN.md`; if it runs long, cut wave 4's polish first, as above.

## Results

- Wave 1 (contracts freeze, `70a937f`): port errors and reply validators, `Booking failed`, `compliance` and `demo_operator` roles, nullable decision inputs, migration `1764001000000_hardening`, seeds (Diane, demo operator, Ramon), skeletons for integration, switches, dev, compliance, booking routes, test helpers, proxy entries, ADR-006, A40 to A45. Gate green.
- Wave 2 (agents A and B, merged `ded6835`, `1f0ba0e`; `test-engineer` held): retry helper and switches and dev endpoint and conformance suites; decision unavailable path, two-step intake. One seam fix (B's specs vs A's constructors). Gate green.
- Wave 3 and 3b (agents B, C, D and the held independent tests; main session wired escalation, redaction, `assertWritable`; `671c231`): booking failure and retry, compliance module, decision-path acceptance, 91 negative tests. Findings fixed in the main session: the independent test helper read `.id` where queue rows carry `applicationId` (test mistake); a 50 ms test timeout abandoned healthy simulated bookings mid-write (test timeout now 500 ms, risk recorded in design.md). Gate green: core 68, contracts 7, base 136, api 478, backoffice 18 files.
- Wave 4 (agents F and G in `C:\wbc\s3f` and `C:\wbc\s3g`): Booking failed queue and panel, Compliance queue and read-only case. Both added one `backTarget` line (merged by hand).
- Wave 5: full cache-bypassed gate green (core 68, contracts 7, base 137, api 481, backoffice 20 files, 159 tests); every AC id has a named test; three fresh reviews (spec-review, rules-auditor, code-review): no blockers. Fixed after review: only explicit outages and timeouts are retried (a defect or database error is rethrown), the retry role check is also in the service, tenant-scope shortcut comments.
- UI check (real API in demo mode on 3101, backoffice on 3100, database `whitebank_test_ui`): journeys walked in a browser: bureau outage referral, Ramon's decline and Compliance queue, a core timeout then Retry by loan ops (booked once), the supervisor without Retry, the loan officer's redacted view (no sanctions wording), the demo operator landing. No console errors. Layout check at 375, 768, 1280, 1920 and 2560 px: no failures after fixing one (the screening result overflowed at 375 px; long values now wrap). Defects found by the walkthrough and fixed: stale web build; outage referral showed a raw trigger code and an empty "No file" bureau; now words and "Not consulted".
- `/impeccable critique` (A: design review in the browser, B: detector; isolated): detector clean; design review found 2 P1 (failed banner without severity or next step; raw JSON and codes on Compliance detail), fixed; P3 retry button accessible name with the applicant, fixed. Left as P2/P3 for the user: failure history rows are attributed to the approving user and repeat per attempt; 1920 px composition; same icon for both booking entries; the dialog is one paragraph and a centred card on a phone.
