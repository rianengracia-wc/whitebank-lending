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
- Review round 1 (fresh agents, light preset): `/spec-review` no blocking findings; `/code-review` no blocker and no security defect, and cleared the typeorm 1.x / @nestjs/typeorm 11 pairing (peer range allows ^1.0.0). Fixed in this round: the vacuous log assertion in the H5 test (now asserts the log output holds no connection details); a race where `stop()` during an in-flight connect left the connection open (new unit test); `migrate.ts` rejects an unknown command before connecting and reports a failed migration safely; `turbo.json` uses `env` for DATABASE_URL so a database-less local run is not cached as a pass (verified with `turbo run test --force`: lint 10/10, build 6/6, test 10/10, base 3 tests, api 11); CI workflow takes `base_ref` through `env` and has `permissions: contents: read` and `timeout-minutes: 20`; `next-env.d.ts` is untracked and ignored; typeorm pinned to `~1.1.3`.
- Extra evidence gathered for the review gaps: B5 in the running app (unknown URL gives 404 inside the shell: header with product name, Main navigation, "Page not found", link back to `/`, no stack text, no horizontal scroll). `migration:run` and `migration:revert` exit 0 on an empty set against the test database; `migration:generate` connects and reports "No changes in database schema were found" (TypeORM exits 1 by design, no file created). Task 2.6: the API smoke test above plus the README commands. Task 3.5: `next dev` started from the README command (port 3200 here). Task 4.2: `.github/workflows/ci.yml` parses (trigger pull_request, permissions contents: read); `node scripts/ci-scope.mjs main` prints no filter because this branch changes root files (run everything).
- D5 and D6 evidence (`turbo run build --filter="...<pkg>" --dry=json`): a change in `@whitebank/ui` builds backoffice and ui only (API skipped); a change in `@whitebank/core` builds api, base, contracts and core (backoffice skipped). D6 literally ("a package used by both apps") cannot occur in S0.

- First real CI run on PR #2 (GitHub Actions, run 46145809347, job passed in 1m26s): the workflow triggered on the pull request and ran lint, test and build (D3). This PR changes root files, so `ci-scope` printed no filter and the whole workspace ran (18 tasks, 0 cached): the root-file branch of the scope rule. The API suite reported 11 tests passed against the Postgres 16 service container, so the three database tests ran and were not skipped (D7). D4 (a failing check reported on a PR), and a real PR showing only some jobs (D5, D6) were not observed on GitHub: no throwaway PRs, by decision; D5 and D6 rest on the turbo dry-run evidence above.
- A first push was rejected because the `gh` token lacked the `workflow` scope needed to push `.github/workflows/ci.yml`; fixed with `gh auth refresh -s workflow`.
- Typecheck added after review (tasks group 6, spec requirement D10): `pnpm typecheck` per package (the backoffice runs `next typegen` first) and a CI step. The first run found that the `ui` tests' jest-dom matcher types were not in the TypeScript program (the setup file sits outside `src`); fixed with `packages/ui/src/vitest-env.d.ts`. Deliberate type errors in a source file and a test file both fail `pnpm typecheck` naming the files. Gate with the cache bypassed: lint 10/10, typecheck 10/10, build 6/6, test 10/10.

## Carried into S1 (found in review, not S0 scope)

- RFC 9457 problem+json errors: add a global exception filter before the first real route (AC-F1-30). Unknown routes currently return Nest's default error body.
- Default-deny auth: add a global guard so a route is closed unless marked public; `GET /health` is the only exemption (ADR-003 R1, AC-F1-02).
- Shell navigation: items data-driven with the active state and link component injected by the app (ui must not import next); no hard-coded `aria-current`; close the sheet on navigation; skip-to-content link; an `h1` on every page; avoid two "Main" landmarks when the sheet is open.
- Request log path: when routes carry ids in the path, log the route pattern instead of the raw path (ADR-003 and no personal data).
- `migration:revert` has no environment guard; add one before any shared environment exists.
- Pin GitHub Actions by commit SHA if the repo goes beyond this challenge.