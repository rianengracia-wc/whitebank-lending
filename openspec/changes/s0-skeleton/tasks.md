# Tasks

Shared files, owned by the main session only (parallel agents report the change they need instead of editing them): root `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `eslint.config.mjs`, `.env.example`, the root `README.md`, `docs/`. A parallel agent may run `pnpm install` in its worktree but never commits the lockfile; the main session regenerates it after merging. Each group documents its own app in its own `README.md` (`apps/api/README.md`, `apps/backoffice/README.md`) and the main session links them from the root README.
Scenario ids used in test tasks: H1 to H11 are `platform-health`, B1 to B5 are `backoffice-shell`, D1 to D9 are `delivery-pipeline`, numbered in the order they appear in each spec.

## 1. Workspace foundation

Owner: main session, serial (wave 1). Folders: root files, every package and app manifest, `docs/ai-evidence.md`. After: nothing. Parallel groups 2, 3 and 4 start only when this group is committed.

- [x] 1.1 Add `tsconfig.base.json`, the root `eslint.config.mjs` (ESLint 9 flat config with typescript-eslint) and update `turbo.json` so `lint`, `test` and `build` run per package with `^build` ordering; verify `pnpm lint` runs across all workspaces without a config error.
- [x] 1.2 Create the manifests for `@whitebank/api`, `@whitebank/backoffice`, `@whitebank/core`, `@whitebank/contracts`, `@whitebank/base` and `@whitebank/ui` with `lint`, `test` and `build` scripts and `workspace:*` dependencies; verify `pnpm install` succeeds and `pnpm -r list --depth -1` shows the six workspaces.
- [x] 1.3 Freeze the shared contract: `packages/core/src/config.types.ts` exports the `AppConfig` type (`databaseUrl`, `port`), and `packages/contracts/src/index.ts` is an empty placeholder with a README saying ports live here (ADR-002); verify `pnpm --filter @whitebank/core build` and `pnpm --filter @whitebank/contracts build` succeed.
- [x] 1.4 Add `.env.example` with `DATABASE_URL` and `PORT`, and confirm real `.env*` files stay ignored; verify `git check-ignore .env` prints `.env` and `.env.example` is tracked.
- [x] 1.5 Toolchain check for the root TypeScript 7 pin: install the API and UI toolchains and build one trivial package; if NestJS, ts-jest or typescript-eslint rejects it, pin TypeScript 5.x workspace-wide; verify `pnpm build` passes and record the decision in `docs/ai-evidence.md`.

## 2. platform-health (API, configuration, logging, migrations)

Owner: parallel agent A. Folders: `apps/api`, `packages/core`, `packages/base`. After: group 1. Tests: Jest; tests that need a database read `DATABASE_URL`, and the "database down" tests use an unreachable address.

- [x] 2.1 Implement `loadConfig` in `packages/core` with Zod and a message naming the missing setting; verify the Jest test for H11 (missing `DATABASE_URL` exits with a message naming it and does not listen) passes.
- [x] 2.2 Implement the request id and structured logging middleware in `packages/core` (allow-listed fields, query string dropped, 128-character id limit); verify Jest tests for H6 (id generated), H7 (id propagated), H8 (malformed id replaced), H9 (log line has id, method, path, status, duration) and H10 (authorization header and body never appear in output) pass.
- [x] 2.3 Add the data source definition and the empty `migrations/` folder in `packages/base`, initialised in the background with a retry every 5 s (`manualInitialization`), exposing connected or not; verify a unit test shows the state is "down" while unreachable and "up" after a successful connect, and confirm a `forFeature` repository can still be registered (the open point in design decision 3).
- [x] 2.4 Bootstrap `apps/api` with `loadConfig`, the middleware and a `GET /health` controller (`SELECT 1`, 1 s timeout, 200 or 503, status fields only); verify Jest integration tests pass for H1 (database up, 200 "ok"/"up"), H2 (unreachable, 503 "degraded"/"down", API keeps answering), H3 (API starts with the database down and health reports it), H4 (unauthenticated probe gets the health response) and H5 (a connection error containing the connection string never reaches the body).
- [x] 2.5 Add `migration:run`, `migration:revert` and `migration:generate` scripts in `apps/api` using the data source from `packages/base`; verify Jest/script tests for D8 (empty set against a reachable database exits 0 and reports nothing to apply) and D9 (unreachable database exits non-zero with a "could not reach the database" message).
- [x] 2.6 Document running the API, its settings and the migration scripts in `apps/api/README.md`; verify a fresh clone following only that file and `.env.example` reaches a 200 from `GET /health`.

## 3. backoffice-shell (UI)

Owner: parallel agent B. Folders: `apps/backoffice`, `packages/ui`. After: group 1. Tests: Vitest with React Testing Library.

- [x] 3.1 Scaffold the Next.js 16 app (App Router, Tailwind 4, shadcn/ui) with Vitest, declaring `packages/ui` as a Tailwind source; verify `pnpm --filter @whitebank/backoffice build` and `test` succeed.
- [x] 3.2 Build `AppShell` in `packages/ui` (header with product name, navigation with one placeholder entry, empty content slot, navigation in a sheet below the desktop breakpoint); verify Vitest tests for B1 (product name, navigation placeholder, empty content area), B2 (no application, decision, approval or booking action) and the markup behind B3 and B4 (a visible navigation trigger on the phone layout, an inline navigation on the desktop layout) pass.
- [x] 3.3 Render the root page inside `AppShell` and add a `not-found` page inside the shell; verify a Vitest test for B5 (readable not-found text, a link back to the root, no stack trace text) passes.
- [x] 3.4 Check B3 (375 px, no horizontal scroll, navigation opens from a visible control) and B4 (1280 px, no horizontal scroll, navigation visible beside the content) in the running app through the `/ship-change` UI check with Playwright MCP; verify by recording the observed widths and outcome in `waves.md`.
- [x] 3.5 Document starting the backoffice in `apps/backoffice/README.md`; verify the commands given start the app on a clean install.

## 4. delivery-pipeline (CI scope)

Owner: parallel agent C. Folders: `.github/workflows`, `scripts`. After: group 1.

- [x] 4.1 Write `scripts/ci-scope.mjs`, which prints the turbo filter for a pull request and drops the filter when a root file that affects every package changed (`package.json`, `pnpm-lock.yaml`, `turbo.json`, `tsconfig.base.json`, `eslint.config.mjs`, `.github/workflows/**`); verify `node --test scripts/ci-scope.test.mjs` passes for a UI-only change (filtered to the backoffice and its dependents), a shared-package change (filtered to that package and both apps) and a root-file change (no filter, everything runs).
- [x] 4.2 Write `.github/workflows/ci.yml`: triggered on pull requests into `develop` and `main`, full git history, Node 22, pnpm 9, a PostgreSQL service with a health check and `DATABASE_URL` pointing at it, then `turbo run lint test build` with the filter from `ci-scope.mjs`; verify the file parses as YAML and `node scripts/ci-scope.mjs` runs locally against `origin/develop`.

## 5. Integration and delivery checks

Owner: main session, serial. After: groups 2, 3 and 4 merged. These checks need the merged result or GitHub.

- [x] 5.1 Run `pnpm install --frozen-lockfile`, then `pnpm lint`, `pnpm test` and `pnpm build` from the root on a clean checkout; verify all three exit 0 (D1).
- [x] 5.2 Add a deliberate lint violation, run `pnpm lint`, then revert it; verify the command fails and names the file (D2) and the tree is clean again.
- [x] 5.3 Push the branch and open the slice's pull request into `develop`; verify CI runs lint, test and build and reports each result on the pull request (D3), and that the database-backed health test passes against the service Postgres (D7).
- [ ] 5.4 (skipped by decision on 2026-11-28; D4 not observed on GitHub) Open a throwaway pull request with one failing test; verify it shows a failed check (D4), then close it without merging.
- [ ] 5.5 (skipped by decision on 2026-11-28; D5 and D6 evidenced by turbo's dry run instead) Open throwaway pull requests that change only a file in `apps/backoffice`, and only a file in a shared package; verify the API's jobs are skipped in the first (D5) and both apps' jobs run in the second (D6), then close them.
- [ ] 5.6 Link the two app READMEs from the root `README.md`, then update `docs/architecture.md` (status from planned to built for S0, limitations), `docs/STATUS.md` (S0 rows) and `docs/ai-evidence.md`; run the drift check against `AGENTS.md` "Where to edit"; verify every Must criterion and every scenario id above has a passing test or a recorded check.

## 6. Typecheck (added after review round 1)

Owner: main session. Added because lint and build do not type-check test files, and Vitest does not type-check at all.

- [x] 6.1 Add a `typecheck` script to every package (`tsc --noEmit`; the backoffice runs `next typegen` first because `next-env.d.ts` is not committed), a `typecheck` turbo task, a root `pnpm typecheck` script and a CI step; verify `pnpm exec turbo run typecheck --force` passes with `next-env.d.ts` and `.next` absent (10/10).
- [x] 6.2 Add a deliberate type error to a test file and a source file, run `pnpm typecheck`, then revert; verify it fails naming the file (D10) and the tree is clean again.