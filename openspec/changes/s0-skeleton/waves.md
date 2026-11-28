# Waves: s0-skeleton

Status: approved
Slice: S0 (`docs/PLAN.md`). Branch: `feat/s0-skeleton`. Preset: `light`. S0 adds no money, no permissions logic beyond the open `GET /health` probe (ADR-003 R1 exemption) and no state machine, so the `rules-auditor` review is skipped; `/spec-review` and `/code-review` still run.
Criteria: S0 has no acceptance file; its criteria are the 25 scenarios in `specs/` (H1 to H11, B1 to B5, D1 to D9) and the Partial rows `LND-NFR-012` and `LND-NFR-016`. Every scenario is Must; nothing in S0 is Should.
Shared-file owner: main session (root `package.json`, lockfile, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `eslint.config.mjs`, `.env.example`, root `README.md`, `docs/`). Parallel agents commit only inside their own folders and never commit `pnpm-lock.yaml`.
Test-engineer: not used in S0. There is no acceptance file to work from, and the tests are written inside each group from the specs. It starts in S1.

| Wave | Group (tasks.md) | Mode | Owner | Folders | Covers | After | Priority |
|---|---|---|---|---|---|---|---|
| 1 | 1 Workspace foundation (1.1 to 1.5) | serial | main session | root files, all manifests, `docs/ai-evidence.md` | NFR-016 | none | Must |
| 2 | 2 platform-health (2.1 to 2.6) | parallel | agent A (worktree) | `apps/api`, `packages/core`, `packages/base` | H1 to H11, D8, D9, NFR-012 | wave 1 | Must |
| 2 | 3 backoffice-shell (3.1 to 3.5) | parallel | agent B (worktree) | `apps/backoffice`, `packages/ui` | B1 to B5 | wave 1 | Must |
| 2 | 4 delivery-pipeline CI (4.1, 4.2) | parallel | agent C (worktree) | `.github/workflows`, `scripts` | D3 to D7 (logic and workflow) | wave 1 | Must |
| 3 | 5 Integration (5.1 to 5.6) | serial | main session | merged tree, GitHub | D1 to D7, B3, B4 | wave 2 merged | Must; 5.4 and 5.5 droppable |

## Wave notes

**Wave 1 gate:** group 1 is committed and `pnpm install`, `pnpm lint` and `pnpm build` pass before any agent starts. Task 1.5 decides whether TypeScript stays at 7 or is pinned to 5.x; agents are started only after that.

**Wave 2:** three agents at once, the cap. The folders are disjoint and there is no `after:` link between them. Each agent loads `nestjs-conventions` (A) or `web-conventions` (B); C has no skill. Each reports the shared-file change it needs (for example a root script) instead of editing it. After merging, the main session regenerates the lockfile and runs `pnpm lint`, `pnpm test`, `pnpm build`.

**Wave 3:**
- 5.1 and 5.2 run locally.
- 5.3 to 5.5 need a push and pull requests on GitHub. The main session pauses and asks you before pushing the branch or opening any throwaway pull request.
- 5.4 and 5.5 (the throwaway pull requests for D4 to D6) are droppable if time is short: D5 and D6 are still covered by the `ci-scope` tests in task 4.1, and D4 is then recorded as not observed on GitHub.
- B3 and B4 (phone and desktop widths) are checked here with the Playwright MCP, and the result is recorded in this file.

## Recorded results

- Wave 1 (a3d5bd1): done. TypeScript 7 rejected, pinned 5.9.3 (typescript-eslint <6.1, ts-jest <7).
- Wave 2: agents A, B, C merged (a1531d3, 7a05bc8, 1e86a02). Worktrees for A and B started from `main` and fast-forwarded themselves to the feature branch; C's branch started from `main` and only adds new files.
- Gate after wave 2 (with DATABASE_URL set to a local throwaway database): `pnpm lint` 10/10, `pnpm build` 6/6, `pnpm test` 10/10; api 11 tests passed including H1, D8 and the real-connect forFeature test. `ci-scope` 3/3 via `node --test "scripts/*.test.mjs"` (Node 22 rejects a bare directory).
- Smoke test of the running API: GET /health 200 {"status":"ok","database":"up"}, X-Request-Id header present, one JSON log line with requestId, method, path, status, durationMs.
- Spec note for D6: no package is shared by both apps in S0 (core is used by the API only, ui by the backoffice only), so D6 is verified through turbo's dependents expansion, not a literal two-app change.
- UI check (task 3.4, Playwright MCP against `next dev`): desktop 1280 px: scrollWidth 1280 = viewport, no horizontal scroll, navigation visible beside the content (B4). Phone 375 px: scrollWidth 375, no horizontal scroll, a visible "Open navigation" button; the navigation dialog opens from it (B3). Observation: the first click right after a fresh dev compile did not open the dialog (probably before hydration); after that it opened reliably, including a close and reopen. The only console error on any page is a missing favicon (404).
- Prototype comparison (found after wave 2): the shell was built from the PRD's information architecture, not from the prototype. The prototype has a dark grouped sidebar (My work, Applications, Closing and booking, Reports), a header with breadcrumb and a user/role control, page header with a primary action, stat cards, tabs and a table. The prototype is a behavior reference only (assumption A19), not a UI to copy, so the shell is not restyled to match it.
- 5.1 (D1): fresh clone of the feature branch, `pnpm install --frozen-lockfile`, then lint 10/10, test 10/10 (core 8, base 2, api 11, ui and backoffice green) and build 6/6, all exit 0. A first attempt in a clone under a very deep temp path failed to start Vitest in `ui` and `backoffice` (`ERR_PACKAGE_IMPORT_NOT_DEFINED "#module-evaluator"`); the same commit passes from a short path, so this is an environment issue (most likely the Windows 260-character path limit, not proven). README now says to clone near the drive root.
- 5.2 (D2): a deliberate unused variable in `packages/core/src/lint-violation.ts` made `pnpm lint` exit 1 naming the file and the rule (`@typescript-eslint/no-unused-vars`); after removing it the tree is clean and lint passes.
- Prototype check: the PRD states it was updated to match the prototype, and the prototype contains the PRD's personas and figures except the Phase 2 platform operator and Tenants screen. It remains a behavior reference only.