# Waves: s14a-list-pagination

Status: approved
Preset: full (list visibility per role and role-scoped totals are touched, so the `rules-auditor` review runs; no money, no state machine).
Branch: `feat/s14a-list-pagination` (the current worktree; one branch and one PR for the slice, archive on this branch before the PR; nothing is pushed). Merge `origin/develop` before the docs wave and before the PR.
Design gate: met (`PRODUCT.md` and `DESIGN.md` exist). The pager and the changed screens are shaped with `/impeccable shape` in step 1.5 before any UI section starts.
Pre-flight: change folder complete and `openspec validate --strict` clean; acceptance file written; the previous slice rows in `docs/STATUS.md` (S6c, S8b, S9c, S10c) are Done. `proposal-verifier` runs at the start of `/ship-change`.
Shared-file owner: the main session: `packages/core` (DTOs, exports), `apps/api/src/openapi.spec.ts`, the BFF route and `server.test.ts`, `lib/api.ts`, `lib/resources.ts`, `lib/queries.ts`, `test-support.tsx`, `packages/ui/src/index.ts`, `primitives.tsx`, module wiring, `package.json`, the lockfile, all docs. No migration, no seed, no `app.module.ts` change. A parallel agent reports the change it needs instead of editing these.
Agent cap: 3 at a time. Every agent starts by checking its worktree has the branch's latest commit, reads `PRODUCT.md`, `DESIGN.md`, the change's specs and design, and loads `nestjs-conventions` or `web-conventions`.
Test database: one of your own per agent, `whitebank_test_s14a` (agent letters appended), names containing `test`. NARROW gate only: eslint on changed files, typecheck of affected packages, only changed and related tests, one test command at a time. Canary specs (routes, BFF allow-list) run once in wave 4. Heavy lock (`mkdir C:/wbc/.heavy.lock`) before any browser or dev-server step, released after; never stop a process this session did not start. `packages/ui` is built to `dist` before the app tests run.
Hard rule for every wave: the F1, F2, F6 (S3), S3b, s8a, s9, s10 acceptance suites and every other `apps/api/src/acceptance/**` suite are not edited and stay green (AC-S14A-22). Failing tests are written before the code they test (UI: two commits, test first).

## Wave table

| Wave | Sections (tasks) | Mode | Owner | AC ids | Priority |
|---|---|---|---|---|---|
| 1 | 1.1 to 1.3 contracts freeze (`PageQuery`, `Paged`, `sendTotal`, DTO extensions, Swagger, `Select` move with re-export); 1.5 `/impeccable shape` of the pager and the nine screens into `screens.md` | Serial | Main session | unblocks all | Must |
| 2 | 2 API implementation (2.1 to 2.8) and its tests 3.1 to 3.3 | Parallel | Agent A (`packages/base/src/{applications,referral,booking,compliance,consents,collections,rulesets,simulators}` controllers and services, `apps/api/src/acceptance/s14a`, `packages/core` spec) | AC-S14A-01 to 09, 24, 25 | Must |
| 2 | Independent API tests | Parallel | `test-engineer` (test files only, `apps/api/src/acceptance/s14a-independent`, from the acceptance file and frozen DTOs, never from the implementation) | AC-S14A-01 to 08, 24 | Must |
| 2 | 4.1, 4.3, 4.4 console foundations (`lib/shared/paging.ts`, `lib/shared/use-paging.ts`, `packages/ui` `Pagination`), test first | Parallel | Agent B (`apps/backoffice/lib/shared` new files, `packages/ui/src/components/pagination*`) | AC-S14A-11, 13, 14, 15 | Must |
| 2 | 4.2 `apiPage`, 4.6 `mockApi`, 4.7 BFF header and `server.test.ts` cases | Serial, alongside the agents | Main session | AC-S14A-10, 12, 20 | Must |
| 3 | 3.0 layout check on every existing route the screens change, before editing them (heavy lock): `/applications`, `/booking`, `/referral`, `/approvals`, `/booking-failed`, `/compliance`, `/collections`, `/rulesets`, `/demo`; older failures fixed first | Serial | Main session | AC-S14A-23 | Must |
| 3 | 4.5 paged `resources` and `queries` (after waves 2 B and the frozen API); 6.1 walkthrough script and test | Serial, main (script can overlap the agents; `scripts/` is disjoint) | Main session | AC-S14A-12, 20, 21 | Must |
| 3 | 5.1 applications list and 5.2 booking queue (with the `ui-screens.test.tsx` count edit) | Parallel | Agent C (`components/applications`, `components/booking`, their tests) | AC-S14A-16, 18, 20 | Must |
| 3 | 5.3 referral, approval, Booking failed, Compliance queues and 5.4 consent records | Parallel | Agent D (`components/referrals`, `components/approvals`, `components/booking-failed`, `components/compliance`, tests beside them) | AC-S14A-17, 19 | Must |
| 3 | 5.3 collections queue and rule-set change log (newest first), 5.5 booked loans | Parallel | Agent E (`components/collections`, `components/rulesets`, `components/demo`, tests beside them) | AC-S14A-17, 19, 26 (Must); booked loans (Should) | Must (booked loans Should, droppable) |
| 4 | 5.6 `/impeccable critique` and polish; layout check at 375, 768, 1280, 1920, 2560 px with 0, 1, 25 and more rows; 6.2 real-API walkthrough as loan officer, approver, loan ops, compliance, collections, credit risk manager and demo operator with 60 and 5,000 applications and the timing; 7.1 and 7.2 gates; `/spec-review`; manual run; `/code-review`; `rules-auditor`; drift check; retro (propose-only); 8 docs after merging `origin/develop`; archive on the branch; PR draft | Serial | Main session | all, AC-S14A-22, 23 | Must |

Wave 2 holds three agents on disjoint folders. The independent tests stay unmerged until Agent A's section lands. Wave 3 agents start only after 4.5 is merged, so each screen is built against the real hooks and API. Test files for AC-S14A-17 and 19 sit beside each agent's screens instead of one shared `queues-paging.test.tsx` (one file would make Agents D and E collide); main updates the test paths in `docs/acceptance/s14a-list-pagination.md` in wave 4.

Routes each UI section calls (all already on the BFF allow-list; the paths do not change, only the query string): `GET /applications` (C), `/queues/referral`, `/queues/approval`, `/queues/booking-failed`, `/queues/compliance`, `/consent-records` (D), `/collections/queue`, `/rulesets/change-log`, `/dev/booked-loans` (E). Task 4.7 adds the `server.test.ts` cases in the same wave as the header change.

## Dependencies

- 2 after: 1.1, 1.2. 4.1/4.3/4.4 after: 1.3. 4.5 after: 1.1, 4.1, 4.2 and API route shapes frozen in 1.2. 5.x after: 4.3, 4.4, 4.5, 4.6, 1.5. 6.2 after: 2, 5, 6.1. 8 after: 7.
- Cuts if time runs short, in this order: booked loans pager, the 5,000-application timing run. The change-log order is not a cut: the MODIFIED block makes newest first the console behaviour. Never cut: AC-S14A-01 (unchanged bodies), 03 (validation), 05 and 08 (role-scoped totals and access), 18 (booking groups), 22 (existing tests green).

## Tests a change invalidates or extends

- **Invalidated, one:** `apps/backoffice/components/case/ui-screens.test.tsx` `prepare then reload` (line 297) asserts `api.sent('GET /applications').length` is 2. The booking queue now reads three status pages per load, so it becomes: each `GET /applications?status=...` key read twice. Owner: Agent C, named in the PR.
- **Enumerates and stays valid:** `rulesets-screens.test.tsx` `AC-S9A-26` renders the order the mock returns, so it stays unedited (the spec scenario is reworded by the MODIFIED block).
- **Extended by added cases:** `apps/backoffice/server.test.ts` (main, 4.7).
- **Enumerate and stay valid, to re-run in wave 4:** `apps/api/src/openapi.spec.ts` route lists (no route added; owner main), `consent-screens.test.tsx` lines 198 and 208 and `collections-screens.test.tsx` lines 62 and 71 (they call `api.sent` with an exact key; they stay green because `mockApi` records keys without `limit` and `offset`, task 4.6), and every test that mocks `GET /applications`, the queues or `/consent-records` (served by the `mockApi` fallback).

## Risks

- `mockApi` is the hinge for the existing component tests; main builds and runs the whole backoffice suite unedited (task 4.6) before any agent touches a screen.
- The referral queue's order moves from JavaScript to SQL (AC-S14A-09 pins it, ties included).
- `history.pushState` with Next 16: fallback is `replaceState` only, recorded in `docs/STATUS.md` if used.
- Three booking requests per refresh against the 600 per minute limit.

## Result (ship-change)

- Waves 1 to 3 built and merged; reviews: `rules-auditor` APPROVE, `spec-review` and `code-review` findings fixed.
- UI check: run with Chrome through `playwright-core` (the Playwright MCP did not connect). Own API (3111) and console (3110), heavy lock held and released. Seven roles, nine changed list screens, 375 to 2560 px, layout check 0 failures, page 2 on every list that had one, no console or API errors. Not done: `/impeccable critique` (two isolated assessments), the 5,000-application timing run, and the pre-edit layout check of the old routes.
- Deviation from the plan: the pre-edit layout check (wave 3 step 3.0) was folded into the final check.
