## Context

`apps/backoffice` has `components/` (31 flat files), `lib/` (46 flat files, 19 of them tests), 19 screen tests at the app root and `app/` (route files only). Specs relied on: `openspec/specs/backoffice-shell/spec.md` and `staff-workspace/spec.md` (behaviour, unchanged); conventions: `AGENTS.md` ("Frontend components only render. Data goes through `lib/queries.ts` and `lib/resources.ts`").

### The import graph (observed, not estimated)

Built by `scratchpad/graph.mjs`: it reads all 122 `.ts/.tsx/.mts/.mjs` files under `apps/backoffice` (minus `node_modules`, `.next`), takes every `from '…'`, `import('…')`, `vi.mock('…')`, `require('…')` and `importActual` specifier, and resolves it to a file.

- Alias imports: **0**. `tsconfig.json` has no `paths`; the only non-relative imports are packages (`@whitebank/*`, `next`, `react`, …). The earlier relative-only count therefore missed nothing.
- Unresolved specifiers: **0**.
- Users per shared candidate (non-test importers): `components/ui.tsx` 27 components; `case-actions` 3 (`case-view`, `case-closure`, `booking-queue`); `case-evidence` 3 (`case-view`, `approval-review`, `referral-review`); `staff-shell`, `env-label`, `console-env-error` 1 each, all `app/layout.tsx`.
- Which screen reaches each file (walking from every `app/**/page.tsx` and `layout.tsx`): every component except `ui.tsx` and `case-actions` is reached from one screen. `case-actions` is reached from `case` and `booking`. `case-evidence`, `approval-review`, `referral-review`, `compliance-case`, `booking-failed-panel`, `consent-panel` and the rest of the panels are reached from `case` only. Five models are used by a route screen and a case panel (`approval-model`, `booking-failed-model`, `compliance-model`, `consent-model`, `referral-model`).
- `case-model.ts` is imported by `staff-shell` (for `navPath`) and `case-actions`, both shared components, and also by `case-evidence`, `case-closure`, `case-view` and `offer-card`.
- Files outside `components/`, `lib/` and the test files that import them: the 15 `app/**/page.tsx`, `app/layout.tsx`, `test-support.tsx`, `proxy.ts`, `app/api/bff/[...path]/route.ts`, `app/api/session/route.ts`, `server.test.ts` (the last four import only `lib/server.ts`).

## Goals / Non-Goals

**Goals**
- Where a file lives says who uses it; a new component has an obvious home.
- A reader opening one route's folder finds its screens and tests together.
- No behaviour change: same routes, same rendered output, same tests (names and assertions).

**Non-Goals**
- No rename of exports, no split or merge of modules (the one rename is the file `ui.tsx`, decision 5), no new tests, no new components.
- No change to `lib/queries.ts`, `lib/resources.ts`, `lib/api.ts` content; no per-feature split of them.
- No change to the BFF allow-list, `proxy.ts`, `vercel.json`, `next.config.mjs`, `vitest.config.mts`.
- `apps/web`, `apps/admin` stay empty; `packages/ui` is not touched.

## Decisions

### 1. Placement rule

> A component used by one feature lives with that feature. Used by two or more features: `components/shared`. Used by more than one app: `packages/ui`.

A *feature* is a route (`app/<route>`) or the case screen (`app/applications/[id]`, with the panels `case-view` composes). The shell in `app/layout.tsx` serves every route, so `staff-shell`, `env-label` and `console-env-error` count as shared. Panels that only `case-view` renders (approval, referral, compliance, booking-failed, consent, documents, history, offer, closure, evidence) belong to `case`, even where a queue on another route shares their domain.

Two corollaries so the rule can be checked:
- **Direction:** code in `components/shared` and `lib/shared` imports only from shared code and from the lib root files (decision 3), never from a feature folder. The graph shows 0 violations in non-test code under the proposed layout.
- **lib follows the domain, not the screen:** `lib/<feature>` holds the pure model of a domain (`approvals`, `referrals`, `compliance`, `booking-failed`, …) even when a queue and a case panel both use it. The five models above would otherwise all land in `lib/shared`, which should hold only what has no domain. A model that shared code needs (`case-model`) goes to `lib/shared`.

Added to `AGENTS.md` (frontend section, task 5.4):

> Backoffice placement: a component used by one feature lives in that feature's folder under `apps/backoffice/components/`; used by two or more features, in `components/shared`; used by more than one app, in `packages/ui`. Models and forms follow their domain under `lib/<feature>`; `lib/shared` holds what shared code needs; `lib/queries.ts`, `lib/resources.ts` and `lib/api.ts` stay at the `lib` root.

### 2. Layout and every path that moves (89 moves)

Left of `→` is the current path under `apps/backoffice/`; the file name is kept unless shown.

`components/shared/`: `staff-shell.tsx`, `env-label.tsx`, `console-env-error.tsx`, `case-actions.tsx`, `ui.tsx` → `primitives.tsx`, test `ui-session.test.tsx`.

`components/case/`: `case-view.tsx`, `approval-review.tsx`, `booking-failed-panel.tsx`, `case-closure.tsx`, `case-evidence.tsx`, `compliance-case.tsx`, `consent-panel.tsx`, `documents-panel.tsx`, `history-panel.tsx`, `offer-card.tsx`, `referral-review.tsx`; tests `booking-failed-screens`, `closure-screens`, `compliance-screens`, `consent-screens`, `documents-panel`, `income-mismatch-screens`, `referral-screens`, `ui-approvals`, `ui-screens` (all `.test.tsx`).

One folder per route (`components/<route>/`): `applications/` (`applications-list.tsx`, `application-form.tsx`), `approvals/` (`approval-queue.tsx`), `booking/` (`booking-queue.tsx`), `booking-failed/` (`booking-failed-queue.tsx`), `collections/` (`collections-screen.tsx`, `collection-case.tsx`, test `collections-screens.test.tsx`), `compliance/` (`compliance-queue.tsx`, `consent-records.tsx`), `demo/` (`demo-screen.tsx`, test `demo-screens.test.tsx`), `login/` (`login-form.tsx`), `referrals/` (`referral-queue.tsx`), `reports/` (`reports-screen.tsx`, test `reports-screens.test.tsx`), `rulesets/` (`rulesets-screen.tsx`, `test-run-panel.tsx`, tests `rulesets-screens.test.tsx`, `rulesets-test-run-screens.test.tsx`).

The `app/` folder is not touched: no file moves into, out of or within it (it already follows Next.js). Its 15 `page.tsx` files and `layout.tsx` get import-line edits only, because the components and lib files they import move. Three tests that used to sit outside `components/` and `lib/` go inside them: `ui-theming.test.tsx` → `components/shared/` (tenant theming of the shell), `env-config.test.tsx` → `lib/shared/` (`appEnv`, `consoleEnvProblem`, `apiBaseUrl`), and `lib/focus-ring.test.ts` → `lib/shared/focus-ring.test.ts` (it reads `app/globals.css`).

`lib/shared/`: `session.ts`, `tenant.ts`, `tenant-context.tsx`, `user-context.tsx`, `status.ts`, `nav.ts`, `case-model.ts`, with their tests (`status`, `nav`, `case-model`).

`lib/<feature>/` (each with its `.test.ts`): `case/` (`closure-form`, `documents-model`, `history-model`, `recommendation-form`), `applications/` (`application-form`), `approvals/` (`approval-model`), `booking-failed/` (`booking-failed-model`), `collections/` (`collections-model`), `compliance/` (`compliance-model`, `consent-model`), `demo/` (`demo-model`), `referrals/` (`referral-model`), `reports/` (`reports-model`), `rulesets/` (`ruleset-model`, `ruleset-test-model`).

Stay put: `lib/api.ts`, `lib/resources.ts`, `lib/queries.ts`, `lib/providers.tsx`, `lib/server.ts`, `app/**` route files, `proxy.ts`, `server.test.ts`, `format-guard.test.ts`, `test-support.tsx`, `vitest.setup.ts`, all config files.

**Screen test placement.** A test file moves whole (no split, no retitle) to the folder holding most of its `it` blocks; a tie goes to the route folder. Counts from the files: `ui-screens` case view 10, form 6, booking queue 3, list 1 → `case`; `consent-screens` 9 vs 6 → `case`; `referral-screens` review 9, offer 3, queue 3 → `case`; `ui-approvals` case 7, history 1, queue 2 → `case`; `compliance-screens` 4 vs 3 → `case`; `booking-failed-screens` 4 vs 3 → `case`; `demo-screens` 9 vs 2 → `demo`; `ui-session` shell 4 vs sign-in 2 → `shared`; `ui-theming` (shell and tenant theming) → `shared`; `env-config` (env and API-address helpers) → `lib/shared`. `server.test.ts` covers `proxy.ts` and the two `app/api` routes and stays; `format-guard.test.ts` computes its root as `join(__dirname, '..', '..')` from the app root and stays.

### 2b. Conventions move into AGENTS.md (same PR)

`web-conventions` (29 lines) and `nestjs-conventions` (21 lines) are rules that always apply, so they go into the root `AGENTS.md` as "Frontend conventions" and "API conventions" sections. Root, not a nested file: the root `CLAUDE.md` only points at the root `AGENTS.md`, and whether a nested `apps/backoffice/AGENTS.md` is loaded by the harness is unconfirmed. The text is copied as written; only paths the move changes are edited (the pure-function bullet says `lib/<feature>/*.ts`, and the placement rule and folder layout are added). Then both skill folders are deleted and every mention is updated: `AGENTS.md` process step 1, `.claude/commands/ship-change.md` (lines 19-20), `.claude/commands/plan-change.md` (line 26), `apps/backoffice/README.md` (line 28). `docs/ai-evidence.md` and the archive are history and stay. Cost: `AGENTS.md` grows by about 50 lines for every session; accepted.

### 3. What stays at the `lib` root, and why `lib/server.ts` is one of them

`AGENTS.md` (non-negotiables) and `web-conventions` name `lib/queries.ts` and `lib/resources.ts` by path, and 22 components import `queries.ts`. Per-feature queries would split a file and rewrite 22 imports for no behaviour; the brief says no change, so they stay whole, with `api.ts` (their error type) and `providers.tsx` (the query provider in `app/layout.tsx`).

`lib/server.ts` also stays. The brief puts "server" helpers in `lib/shared` **and** says `proxy.ts`, the BFF allow-list and `vercel.json` stay untouched. Both cannot hold: `proxy.ts`, `app/api/bff/[...path]/route.ts`, `app/api/session/route.ts` and `server.test.ts` import `lib/server.ts`, so moving it edits all four. Keeping the stricter statement costs nothing now and leaves the security-relevant files byte-identical (open question 2).

### 4. Import rewriting

Computed from the graph and the mapping (for each import, new relative specifier vs old): **287 import lines in 80 files change**; 15 `app/**/page.tsx`, `app/layout.tsx` and `test-support.tsx` change only in import lines. Apply with a script over the graph (not by hand), then verify with `typecheck`, lint and the tests, and re-run the graph script: 0 unresolved, 0 aliases, 0 shared-to-feature imports.

Test files whose imports change (26 of 39): the 17 moved screen tests (`booking-failed-screens`, `closure-screens`, `collections-screens`, `compliance-screens`, `consent-screens`, `demo-screens`, `documents-panel`, `env-config`, `income-mismatch-screens`, `referral-screens`, `reports-screens`, `rulesets-screens`, `rulesets-test-run-screens`, `ui-approvals`, `ui-screens`, `ui-session`, `ui-theming`) and 9 `lib` tests (`application-form`, `approval-model`, `case-model`, `collections-model`, `demo-model`, `nav`, `recommendation-form`, `referral-model`, `ruleset-model`; each imports `../test-support`, `./api`, `./nav`, `./server` or `./status` across the new folders). Not changed by import: `app/not-found.test.tsx`, `format-guard.test.ts`, `server.test.ts`, and ten moved `lib` tests whose imports stay in their folder (`status`, `closure-form`, `documents-model`, `history-model`, `booking-failed-model`, `compliance-model`, `consent-model`, `reports-model`, `ruleset-test-model`, `focus-ring`). One non-import edit: `focus-ring.test.ts` reads `join(__dirname, '..', 'app', 'globals.css')`; from `lib/shared/` it becomes `join(__dirname, '..', '..', 'app', 'globals.css')`.

### 5. `ui.tsx` is a vague name → `components/shared/primitives.tsx`

`ui.tsx` holds 12 small building blocks (`inputClass`, `Select`, `PageHeader`, `Alert`, `Loading`, `SimulatedLabel`, `StatusBadge`, `CaseRef`, `Initials`, `Section`, `Fact`, `Disclosure`). It sits next to the cross-app package `@whitebank/ui` (`Button`, `ConfirmDialog`, `AppShell`, `cn`), and files import both (`components/application-form.tsx` imports `@whitebank/ui` and `./ui`). Every one of its 27 importers has its path rewritten by this change anyway, so the rename adds no edits. Chosen: `primitives.tsx`. Rejected: keep `ui.tsx` (the confusion stays); `console-ui.tsx` (still "ui"); splitting into forms/feedback/display files (changes the named imports in 27 files, a code change, not a move). The split is a possible later change.

### 6. Verification that nothing changed

- Before the first move: `pnpm install` in this worktree (it has no `node_modules`, so no baseline could be taken during planning), then `vitest run --reporter=json` and record: 39 test files, 404 `it/test` lines by static count, and the sorted list of full test names; `next build` route table.
- After: same file count, same sorted list of full test names, all passing; `typecheck`, `lint`, `build` pass; same route table.
- Content check: for every moved file, the text minus `import`/`from` lines equals the old text (script), except `focus-ring.test.ts` (one path line) and the `primitives.tsx` rename (content identical).
- `git diff -M --stat` shows the moves as renames; `git diff --exit-code` on `proxy.ts`, `vercel.json`, `app/api/**`, `server.test.ts`, `next.config.mjs`, `vitest.config.mts`, `lib/server.ts`, `lib/queries.ts`, `lib/resources.ts`, `lib/api.ts`.
- `vitest.config.mts` sets `environment: 'jsdom'` and `setupFiles: ['./vitest.setup.ts']` and no `include`, so Vitest's default recursive test glob applies and `setupFiles` resolves from the app root, which does not move. The default glob is Vitest's documented behaviour and not yet confirmed in this repo: task 1.2 runs `vitest list` before and after and compares. `tsconfig.json` includes `**/*.ts(x)` and `eslint .` is recursive. `format-guard.test.ts` scans `apps/backoffice/components` recursively, so the moved components stay covered; it does not scan `lib`, as today.
- A walkthrough of each route against the real API with own ports and an own database (as `ship-change` requires); `docs/ui-checks/layout-check.md` is for screens that change and none does, so one width per route is enough to see that each page still renders.

### 7. Is a delta spec needed? No.

The `backoffice-shell` and `staff-workspace` requirements describe what staff see and do; none describes where a file lives, and none changes. A delta with no changed requirement would be empty, and the specs rule says specs never describe implementation. The proposal lists no modified capability. `openspec status` will show the `specs` artifact as not done because the CLI has no way to mark it skipped in this version (`skip_specs` in `.openspec.yaml` was tried and ignored); `tasks.md` is written regardless.

## Risks / Trade-offs

- **Merge conflicts with open slices.** Worktrees `s5b-ocr-mismatch`, `s8b-booked-loans-collections`, `s10c-portfolio-reports` hold branches with changes under `apps/backoffice` (11, 17 and 7 files against the local `develop`, which may be stale, so whether they are merged is unverified). → Merge this change when none is open, or have each rebase onto it: git follows a moved file when it stays similar, and a file those slices add at an old path has to be moved by its owner. Do the moves with `git mv` and review with `-M`.
- **A string path the graph cannot see.** `focus-ring.test.ts` showed one; a search for `readFileSync`, `__dirname`, `import.meta` and `process.cwd` in the app found only it and `format-guard.test.ts` (unaffected). → The test run catches any other.
- **Stale docs.** Paths in `apps/backoffice/README.md` (the `lib/` examples line), `docs/architecture.md` (`lib/reports-model.ts` twice, `lib/closure-form.ts`, `components/documents-panel.tsx`, `lib/documents-model.ts`), `docs/STATUS.md` (test file names on six rows) and the conventions in the two skills go stale. → Updated in the same change (tasks 5.x). Historical files are left alone: `openspec/changes/archive/**`, `.impeccable/critique/**`, the scope text of done slices in `openspec/slices.json`.
- **`case/` becomes the biggest folder** (11 components, 9 tests). → That mirrors the screen, which is the largest in the console.
- **Rename similarity:** tiny files with one edited import may fall under git's rename threshold in `git log --follow`. → Accepted; the PR is squash-merged.

## Migration Plan

One PR, no data or deploy steps. Order: moves and import rewrite together in one working tree (an intermediate state does not compile), then the verification above, then docs. Rollback is a revert of the squash commit. The Vercel `ignoreCommand` only watches `apps/backoffice` and shared packages, so the build runs as for any backoffice change.

## Open Questions

1. **`case-evidence`:** the brief lists it as shared; the rule and the graph put it in `components/case` (all three users are case panels). Default here: `case`. If shared is wanted, it is a one-line change in the mapping and `case-view`, `approval-review`, `referral-review` import from `../shared`.
2. **`lib/server.ts`:** stays at the root (decision 3). Alternative: move it to `lib/shared` and accept one import-line edit in each of `proxy.ts`, the BFF route, the session route and `server.test.ts`; the allow-list itself stays untouched either way.
3. **`primitives.tsx`** is a proposed name; `ui.tsx` kept is the alternative.
4. Should a small Vitest guard enforce "shared imports no feature folder"? Not in this change (it would add a test); the graph script checks it once.
