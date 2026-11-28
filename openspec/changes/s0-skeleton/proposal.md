# Proposal

Ticket: none (this project has no ticket keys). Slice S0 in `docs/PLAN.md`. PRD requirements: `LND-NFR-012` (Partial: structured logs with a request id and a health endpoint only) and `LND-NFR-016` (Partial: monorepo packages with the ports location in `packages/contracts`). See `docs/ROADMAP.md` S0 table.

## Why

There is no runnable code yet. Every later slice (F1, F2, hardening) needs a working monorepo, an API that starts and reports its health, a staff UI shell, and CI that checks each change, so that tooling problems show up before any lending logic exists. S0 is built first and alone because everything else depends on it.

## What Changes

- A pnpm and Turborepo monorepo with `apps/api` (NestJS 11, TypeScript), `apps/backoffice` (Next.js 16, React 19, Tailwind 4, shadcn/ui) and the shared packages `packages/core`, `packages/contracts`, `packages/base`, `packages/ui`. `apps/web` and `apps/admin` stay empty.
- The API starts, connects to PostgreSQL through TypeORM with an empty migration set and migration scripts, and answers `GET /health` with its status and database connectivity.
- Every API request gets a request id, and every log line is structured JSON carrying that id and no personal data.
- The backoffice renders an empty, responsive shell with a navigation placeholder.
- GitHub Actions CI runs lint, test and build only for packages touched by the diff, with a Postgres service for tests. Root `pnpm lint`, `pnpm test` and `pnpm build` work locally.
- Out of scope: seeded users, login, roles, any lending behavior, containers, deployment and e2e specs.

## Capabilities

### New Capabilities
- `platform-health`: the API reports whether it and its database are up, takes its configuration from the environment and fails fast when a setting is missing, and logs every request as structured JSON with a request id and no personal data.
- `backoffice-shell`: the staff UI renders an empty application shell with a navigation placeholder that works at phone and desktop widths.
- `delivery-pipeline`: lint, test and build run for the whole workspace locally and, in CI, only for the packages a change touches, with a Postgres service available to tests; database migration scripts run against an empty migration set.

### Modified Capabilities
None. There are no existing specs.

## Impact

- New code under `apps/api`, `apps/backoffice` and `packages/*`; new root and per-package configuration; `.github/workflows/ci.yml`.
- New dependencies: NestJS 11, TypeORM, `pg`, Next.js 16, React 19, Tailwind 4, shadcn/ui, Jest, Vitest, ESLint 9.
- No change to `AGENTS.md`, the ADRs or the acceptance documents. `docs/architecture.md` and `docs/STATUS.md` are updated at the end of the slice.
- Modules touched, and why: `PLT` and `NFR` only, as the foundation for the observability and modularity requirements. No `INT`, `DEC`, `WF`, `BKG` or `IH` behavior is built here.
