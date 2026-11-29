# Waves: s2-f2-joel

Status: approved
Preset: full (the change touches money, permissions and a state machine, so the `rules-auditor` review runs).
Branch: `feat/s2-f2-joel` (one branch and one PR for the slice; the archive happens on this branch before the PR).
Design gate: met (`PRODUCT.md`, `DESIGN.md`, `.impeccable/design.json` exist). Screens are shaped in task 6.0 before wave 4.
Shared-file owner: the main session (migrations, module wiring `app.module.ts`, `package.json` files and the lockfile, `packages/core/src/shared/*`, the proxy allow-list, `lib/resources.ts` and `lib/queries.ts` route entries, the shared case page and navigation, `docs/`). A parallel agent reports the change it needs.
Agent cap: 3 at a time. Every agent starts by checking that its worktree contains the feature branch's latest commit, reads `PRODUCT.md`, `DESIGN.md`, the change's specs and design, and loads `nestjs-conventions` or `web-conventions`.
Test databases: one throwaway database per agent (`whitebank_test_<letter>`), names containing `test`; DB test tasks run one at a time in the main session gates.

## Wave table

| Wave | Sections (tasks) | Mode | Owner | AC ids | Priority |
|---|---|---|---|---|---|
| 1 | 1 Contracts freeze (1.1 to 1.9) | Serial | Main session | none directly; unblocks all | Must |
| 2 | 2 tenant-theming core and API (2.1, 2.2, 2.3, 2.5) | Parallel | Agent A | AC-PLT-01, 02, 03, 07, 08 | Must (03 Should) |
| 2 | 3 referral-routing and decisioning (3.1 to 3.6) | Parallel | Agent B | AC-F2-01, 02, 03, 04, 05, 06 (data), 07, 24 (data) | Must (02, 04, 05, 24 Should) |
| 2 | 7 independent tests (7.1) | Parallel | `test-engineer` | Must criteria of F2 and PLT | Must |
| 2 | 6.0 shape the six screens | Serial, alongside, with the user | Main session | AC-F2-06, 22, 23, 24 (UX) | Must |
| 2b | 2.4 tenant time zone in the decision service | Serial, small, after wave 2 merges | Main session | AC-PLT-08 | Must |
| 3 | 4 recommendation, approval, counter-offer, booking (4.1 to 4.7) | Parallel | Agent D (after wave 2, section 3) | AC-F2-08 to 21 | Must (17, 21 Should) |
| 3 | 5 console theming (5.1 to 5.4) | Parallel | Agent E (after wave 2, section 2) | AC-PLT-04, 05, 06, 07, 09 | Must (06, 09 Should) |
| 4 | 6 officer screens (6.2, 6.3, 6.6) | Parallel | Agent F (after waves 3 and 6.0) | AC-F2-04, 06, 09, 10, 18, 22 | Must (04, 22 Should) |
| 4 | 6 approver screens (6.4, 6.5, 6.7) | Parallel | Agent G (after waves 3 and 6.0) | AC-F2-12, 13, 21, 24 | Must (21, 24 Should) |
| 4b | 6.1 pure functions and 6.8 landing, navigation, case-page wiring | Serial, main session, before F and G start and after they finish | Main session | AC-F2-09, 10, 12, 13, 18, 22 | Must |
| 5 | 8 Integration, reviews and delivery (8.1 to 8.10) | Serial | Main session | all | Must |

Task 6.1 (the pure functions) is written first in wave 4b so both screen agents share them.

## Sections: folders, dependencies, tests

- **1 Contracts freeze.** Folders: `packages/core`, `packages/contracts` (unchanged), `packages/base` entities, migrations and seeds, module skeletons, test helpers, root files, `docs/`. After: nothing. Tests: unit tests for the action table and DTO validation, the migration revert test, seed idempotence, the exact route list. Gate: `pnpm lint`, `typecheck`, `test`, `build`.
- **2 tenant-theming core and API (agent A).** Folders: `packages/core/src` (new `format.ts`, `theme.ts`, contrast helpers) and `packages/base/src/tenant-settings`. After: 1. Tests: Jest unit tests and supertest against the real database.
- **3 referral-routing and decisioning (agent B).** Folders: `packages/base/src/decisioning` (including the service and `dates.ts`), `packages/base/src/applications`, `packages/base/src/referral`, `packages/base/src/simulators` (Joel only). After: 1. The application DTO assembly (offer, referral, recommendation, approval, authority limit) belongs to this agent so agent D never edits `applications`. Tests: Jest with supertest against the real database.
- **7 independent tests.** Folder: `apps/api/src/acceptance/f2` only. After: 1 (acceptance files and the frozen contracts). Runs against the merged build at the end of wave 3.
- **4 recommendation, approval, counter-offer, booking (agent D).** Folders: `packages/base/src/recommendations`, `approvals`, `booking`, `history`. After: 3 (statuses, visibility and fixtures). Tests: Jest with supertest; escalation and the concurrent approval use real transactions.
- **5 console theming (agent E).** Folders: `apps/backoffice/lib` (tenant, theme provider, `format.ts`), `app/layout.tsx`, `app/globals.css`, `apps/backoffice/components` (replacing formatting calls only), `packages/ui/src` (tokens only). After: 2. Tests: Vitest with React Testing Library.
- **6 screens (agents F and G).** Folders F: `apps/backoffice/app/referrals`, `components/referral-*`, the recommendation form and the offer screen. Folders G: `apps/backoffice/app/approvals`, `components/approval-*` and the history panel. Routes called (each already has its proxy allow-list entry from task 1.8): F `GET /queues/referral`, `GET /applications/:id`, `.../decision`, `.../history`, `GET /override-reasons`, `POST .../recommendation`, `POST .../accept-offer`; G `GET /queues/approval`, `GET /applications/:id`, `.../recommendation`, `POST .../approval`, `POST .../decline`, `.../history`. After: waves 3 and task 6.0. Tests: Vitest with typed fixtures; each screen passes the layout check in wave 5.
- **8 integration and delivery.** Main session: merge, route list and allow-list exactness, Joel and Maria journeys, criteria check, real-API walkthrough as four roles, layout check at 375, 768, 1280, 1920 and 2560 px, `/impeccable critique`, CI-parity fresh clone, the three reviews, drift check, retro, archive on this branch, PR draft.

## Conflicts resolved in the plan

- `dates.ts` lives under `decisioning/service`, which agent B owns, so task 2.4 moves to the main session (wave 2b) once `tenantDate` from agent A is merged.
- Agents F and G both need the shared case page, navigation and `ui.tsx`; those edits are made by the main session in wave 4b, and F and G add their own files only.
- Agent E edits existing components for formatting while D works only in `packages/base`, so wave 3 has disjoint folders.

## Gates and decisions for the user

- Proposal gate: the `proposal-verifier` agent runs first (`APPROVE` continues).
- Task 6.0 needs you: you approve the screen briefs before wave 4. If you cannot be present, the briefs follow `docs/ui-reference/s2-prototype-notes.md` and `DESIGN.md`, and I record that.
- UI check gate (wave 5): you are asked after the critique and the real-API walkthrough.
- ADR-003 R1 amendment (optional, not blocking): `GET /tenant-config` is authenticated in this slice; the sign-in screen uses the default theme. Amend R1 later only if you want the sign-in screen tenant-themed.
- PR draft gate: I show the PR body; you push, open and merge.

## Droppable (Should) and the cut order if time runs short

Last in their groups: AC-PLT-09 (guard test), AC-PLT-06, AC-PLT-03, AC-F2-24, AC-F2-21 UI panel (the API history stays), AC-F2-04 queue polish, AC-F2-22 (informational SLA), AC-F2-17 decline path UI. Cut order: guard test, the Should UI items, then the API Should items. Never cut a Must or any test of a Must.

## Time estimate (rough, with the three-agent cap)

Wave 1 about 1.5 hours, wave 2 about 1.5, wave 3 about 1.5, wave 4 about 1.5, wave 5 about 2. About eight hours of work, leaving Monday for S3 and Tuesday morning for S4.

## Results

- Wave 1 (main session, contracts freeze, tasks 1.1 to 1.9): done. Statuses Recommended, Approved and Escalated; role actions `recommend`, `decide_referral`, `view_referral_queue`, `view_approval_queue`, `view_recommended_applications` (the approver keeps `view_all_applications` until task 3.3 replaces it with the recommendation visibility rule); DTOs for the offer, referral, recommendation, approval, queue rows and tenant settings; request validation for the recommendation and the decline; `RuleSetConfig.referral` and `authorityLimits` (optional, so v1 behaves as before); two migrations (`referral_and_approval`, `tenant_settings`) with append-only triggers on `recommendations` and `approvals`; rule set v2, Joel, the override reasons and the WhiteBank tenant settings seeded; skeleton modules and routes for the queues, recommendations, approvals and tenant config (all behind `@Roles`, stubs answer 501); the exact route list test, the proxy allow-list and the frontend resources and query hooks; test helpers for every new status, a rule-set-with-limit helper and a tenant settings helper.
- Changes the freeze forced on S1 tests: seeding the real rule set v2 made new applications pin v2, so the two AC-F1-10 tests now add their own v3 and assert v2 as the pinned version (the behaviour they prove, an earlier application keeping its version, is unchanged); the schema revert test undoes four migrations; the seed test checks the new counts. Eslint now allows a leading underscore for a parameter a frozen contract declares but does not use yet.
- Defect found by the gate, not by a test of ours: the AC-F1-11 age test built birth dates from the UTC date while the API computes age on the Manila date (round 1 fix), so it failed between 16:00 and 24:00 UTC. It now uses the Manila date.
- Gate (cache bypassed, real database): lint, typecheck and build 18/18; tests core 28, base 54, api 237, ui and backoffice suites all passing.
- Open item for the agents: task 3.2 must also set `offered_amount` and `offered_tenor_months` when an application is auto-approved (the migration backfilled existing rows only).
- Wave 2 (agents A and B and the independent test-engineer in parallel worktrees, merged `e42ef47`, `403e865`; both started from `197f3bb` after the base check): done. A: validator and contrast checks, `formatMoney`, `formatDateTime`, `tenantDate`, `GET /tenant-config` (authenticated, falls back to the default theme for an invalid record) with its README; 22 new core tests and 8 API tests. B: referral triggers in `decide` (v1 behaviour unchanged), the referral and recommendation data on the application DTO, the approver visibility rule with `ApplicationsService.canSee`, the two queues, the Joel referral test, `DecisionDto.inputs` (task 3.7, added after the screen shaping found AC-F2-06 had no bureau summary to show), the applications README. The approver lost `view_all_applications`, so five S1 tests that read as Rina now read as Paolo or expect 403 (the behaviour change AC-F2-07 and A34 intend). Task 2.4 (tenant time zone for business dates) was done in the main session, with tests.
  - Independent tests: the test-engineer wrote 48 tests from the criteria and contracts only (AC-F2-01, 03, 06 to 16, 18 to 20; AC-PLT-01, 02, 04, 05) on branch `worktree-agent-a95ce9d74842a12c4` (`ace6aee`); 36 fail for the right reason (501 stubs, the old trigger logic). They are held unmerged until the implementations exist (end of wave 3), so the gate stays green. It noted that fixtures defaulted to rule set v1, which has no authority limits; the helper now defaults Recommended, Approved and Escalated fixtures to v2. It also found the missing bureau summary, which became task 3.7.
  - Gate (cache bypassed, real database): lint, typecheck and build 18/18; tests core 51, base 62, api 253, ui and backoffice suites passing.- Wave 3 (agents D and E in parallel worktrees, then the held independent tests merged `e0b97fb`): done. D: recommendations (every one an override, A31), approvals with the authority limit pinned to the rule-set version, escalation (row, status and history committed, then 403; Escalated is terminal but open, A33), accept-offer after approval, booking on `offered_amount` and `offered_tenor_months`, history entries, READMEs. E: `useFormat()` and the tenant provider, theme CSS variables before first paint, shell name and logo, the format guard test. E found that the core root cannot be bundled by Next, so the formatters and the theme validator moved to `core/shared` (`c0b378c`).
  - Independent tests: 48 merged; 2 failed on the first run, both test mistakes (an unsorted expected field list; rule-set pollution between tests, fixed with an `afterEach` that restores a version with Rina's normal limit). Recorded for `docs/ai-evidence.md` as corrected test mistakes, not implementation defects.
  - Added in the main session: `GENERIC_DECLINE_TEXT` and `ApprovalDto.borrowerText` (the declined approval shows borrower-safe text, never the staff rationale), with an assertion in `approvals.spec.ts`.
  - Gate (cache bypassed, real database, serial): lint, typecheck and build 18/18; tests core 54, base 62, api 330, ui and backoffice (11 files) passing.
- Wave 4b (main session, `deece7f`): navigation (Referrals for the officer, Approvals for the approver), the approver lands on `/approvals`, `Section` and `Fact` moved to `ui.tsx`, four slot components on the case page (`OfferCard`, `ReferralReview`, `ApprovalReview`, `HistoryPanel`), and `CaseActions` now also accepts an offer on an Approved case. Three S1 UI tests updated for the new landing and entries.
- Wave 4 (agents F and G in short-path worktrees `C:\wbc\f`, `C:\wbc\g`, from `deece7f`; `874e754`, `1bbe302`): done. F: referral queue, review with the recommendation form, offer card. G: approver queue, decision card with the Escalated banner and decline dialog, history panel. Neither needed a shared-file change.
  - Gaps recorded: the approver queue header cannot show "Your limit" (not on `QueueRowDto`); "Above your limit" is inferred from a negative headroom; the change note is in words because the UI may not do money arithmetic; history entries show the reason code, not its label; a failed decline shows in the page alert because the dialog closes; the focus after sending a recommendation is untested.
  - Not yet done: the layout check at five widths and the real-API walkthrough (wave 5).
  - Gate (cache bypassed, real database, serial): lint, typecheck and build 18/18; tests core 54, base 62, api 330, ui 1 file, backoffice 15 files, all passing.
- Wave 5 reviews (fresh agents): rules-auditor PASS; code-review no blocking findings; spec-review one blocking finding (the 409 for approving a recommendation to decline had a test but no scenario: scenario added under AC-F2-15); CI-parity fresh clone (`C:\wbc\ci`, `CI=true`, DB `whitebank_test`): install, lint, typecheck, build and test all pass (api 330).
  - Fixed after review: `accept-offer` and `prepare` return the full application from `ApplicationsService.get` (they hard-coded referral, recommendation, approval and limit as null); the escalation 403 text uses the tenant settings; a logo URL must be https or a same-origin path (AC-PLT-03, new test); every case action refreshes the queues. Assumptions A38 (a counter-offer may exceed the request) and A39 (Escalated is terminal; an approver with no limit is refused with nothing stored) recorded.
  - Known and accepted: the booking replay check compares the key and status, not a payload fingerprint (the payload is only the application id in the path; ADR-004 R4, listed in the design notes).
- Wave 5 real-API walkthrough (demo database, built output, Playwright): Joel's whole journey as the four roles through the console: Paolo submitted PHP 200,000 over 36 months (Referred, thin file), recommended a counter-offer of PHP 120,000 over 36 months; Rina's queue showed the Override chip and headroom, she approved; Paolo accepted; Marco prepared; Ella approved the booking (Booked, disbursement PHP 120,000.00 simulated). Layout check at 375, 768, 1280, 1920 and 2560 px over 45 role/route/width combinations: no overflow, targets, cursor or centring failures; the only reports were the two empty queues (a limit of the check, now noted in the doc); the approvals queue with a row fills the column at every width.
  - Defects found only by the real API and fixed: the approver could not read `GET /override-reasons` (403, so the decline dialog had no reasons; the wave 1 contract gave it to the officer only; the independent test had asserted the 403 and was corrected), and every case page called it for roles that may not (now fetched only where the review applies); the accept, prepare and booking-approval confirmations and the case figure showed the requested PHP 200,000 after a PHP 120,000 counter-offer (they now use the offered terms); the case showed the score and reason codes twice for the officer; history lines read "Paolo Tan: Submitted by Paolo Tan, now Submitted"; "1 years"; collapsed evidence had no expand marker; the first Submit click on the new-application form did nothing twice in a scripted run and worked on the third try (not reproduced; to watch).
  - Known: the demo cannot show the escalation, because the product maximum (PHP 500,000) is below the approver's limit (PHP 1,000,000); AC-F2-13 and AC-F2-14 are proven by the API tests with limits and amounts above it. Focus returns to the page body, not the summary, after a recommendation is sent.
