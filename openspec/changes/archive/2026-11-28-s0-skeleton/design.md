# Design

## Context

Greenfield: `apps/*` and `packages/*` hold only `.gitkeep`. The repo already has `pnpm-workspace.yaml`, a `turbo.json` (build, test, lint tasks) and a root `package.json` with `turbo`, `typescript` and `@fission-ai/openspec`. Development is on Windows with a local PostgreSQL (assumption A18); CI is GitHub Actions on a private free-plan repo, so merges cannot be blocked by branch protection (see `CONTRIBUTING.md`). Motivation: see `proposal.md`. Behavior: see `specs/`. Binding rules: ADR-001 to ADR-005; S0 builds none of their behavior, but its layout must not make them harder (ports live in `packages/contracts`, feature modules in `packages/base`).

## Goals / Non-Goals

**Goals:**
- Each later slice starts from a working, checked workspace with a place for every kind of code named in `AGENTS.md`.
- A single `pnpm lint`, `pnpm test`, `pnpm build` loop that is the same locally and in CI.
- Parallel agents can work in disjoint folders in S1 without touching shared files.

**Non-Goals:**
- No authentication, roles, seeded users, lending entities or ports with behavior (S1 onward).
- No containers, deployment, e2e specs, metrics or tracing (`LND-NFR-012` is Partial on purpose).

## Decisions

1. **Package names and build.** Packages are `@whitebank/core`, `@whitebank/contracts`, `@whitebank/base`, `@whitebank/ui`; apps are `@whitebank/api` and `@whitebank/backoffice`. Library packages compile with `tsc` to `dist/` and are consumed through `workspace:*`; `turbo.json`'s `^build` dependency builds them first. Alternative: consume TypeScript sources directly through path aliases. Rejected: it hides build-order problems that CI should catch, and Nest and Next resolve aliases differently.
2. **Health is a small hand-written controller**, running `SELECT 1` with a 1 s timeout through the TypeORM data source and returning 200 or 503. Alternative: `@nestjs/terminus`. Rejected: a dependency for about 20 lines.
3. **The API starts without a database.** The data source is created with TypeORM's `manualInitialization` and initialised in the background with a retry every 5 s; health reports `database: "down"` until it connects. Alternative: let Nest's default retry crash the process after about 30 s. Rejected: the spec requires the API to start and report. To confirm when implementing: that `manualInitialization` leaves the module usable by later `forFeature` repositories.
4. **Configuration is validated with Zod** in `packages/core` (`loadConfig`), at bootstrap, and fails with a message naming the setting (`DATABASE_URL`, `PORT`). `.env.example` documents the settings; real `.env*` stays ignored. Alternative: `@nestjs/config`. Rejected: Zod is already in the stack and gives the fail-fast message directly.
5. **Request id and logging are one hand-written middleware** in `packages/core`: it takes a well-formed `X-Request-Id` (at most 128 characters, characters `[A-Za-z0-9._-]`) or generates a UUID, sets the response header, and on response finish writes one JSON line with request id, method, path without the query string, status and duration. Only those fields are ever logged, so bodies, headers and query strings cannot leak. Alternative: `pino-http` with redaction. Rejected for now: allow-listing fields is safer than redacting, and it adds no dependency. Reconsider if log levels or transports are needed.
6. **Migrations.** The data source definition and the empty `migrations/` folder live in `packages/base`; `migration:run`, `migration:revert` and `migration:generate` scripts are in `apps/api` and use the TypeORM CLI. Migrations are owned by the main session in later slices (parallel agents do not edit them).
7. **Backoffice shell.** Next.js 16 app router with Tailwind 4 and shadcn/ui. The `AppShell` component (header, navigation, content slot) lives in `packages/ui` so every staff screen shares it; below the desktop breakpoint the navigation opens from a button in a sheet. Tailwind 4 needs the shared package declared as a source so its classes are generated. A `not-found` page renders inside the shell.
8. **Lint and tests.** One ESLint 9 flat config at the root with `typescript-eslint`; Jest for `apps/api` and the packages, Vitest for `apps/backoffice` and `packages/ui`. Packages with no tests yet run with pass-with-no-tests so `pnpm test` is green.
9. **CI scope.** One workflow, triggered on pull requests into `develop` and `main`, runs `turbo run lint test build --filter="...[origin/<base>]"` (changed packages and their dependents) with full git history. A small script, `scripts/ci-scope.mjs`, decides when to drop the filter: if a root file that affects every package changed (`package.json`, `pnpm-lock.yaml`, `turbo.json`, `tsconfig.base.json`, `eslint.config.mjs`, `.github/workflows/**`) it runs everything. Alternative: per-app jobs with a path filter. Rejected: it duplicates what the dependency graph already knows. A PostgreSQL service container is declared in the workflow and `DATABASE_URL` points at it. This does not conflict with "no containers" in `docs/PLAN.md` and A18: that rule means no Dockerfile or container deployment of our own; the Postgres service is GitHub-provided test infrastructure.

## Risks / Trade-offs

- **TypeScript 7 in the root `package.json`** (the Port Kit says 5) may not be supported by NestJS, ts-jest or typescript-eslint → check at scaffold time; if a tool fails, pin TypeScript 5.x in the workspace and record the reason in `docs/ai-evidence.md`.
- **A root-file change silently runs nothing** because no package changed → the `ci-scope` script runs everything for those files, and has its own test.
- **Tailwind 4 not seeing classes from `packages/ui`** → declare the package as a source in the app stylesheet; the shell test and the UI check catch a missing style.
- **Windows symlinks and line endings** in pnpm workspaces → `.gitattributes` forces LF; if a symlink fails, enable Windows developer mode.
- **API tests need a local PostgreSQL** → `.env.example` and the README say so; tests that need a database read `DATABASE_URL` and the "database down" tests use an unreachable address so they run anywhere.
- **CI behavior can only be observed on GitHub** → the pipeline scenarios are verified by opening the slice's pull request and recording the results; only `ci-scope.mjs` has an automated test.
- **No merge blocking** on the free plan → a red check is visible but not enforced; the pre-push hook and `CONTRIBUTING.md` are the guard.
