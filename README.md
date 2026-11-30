# WhiteBank Lending

White-label loan origination and decisioning for banks (Philippines first). This repo is an MVP slice: a personal loan from application to booking, with automated decisioning, referral review, authority limits, maker-checker and exact, idempotent booking. All external services (bureau, KYC/AML, core banking, disbursement) are **simulated** behind ports.

## Stack
Node 22, NestJS 11, TypeScript, TypeORM on PostgreSQL, `decimal.js` for money. Next.js 16, React 19, Tailwind 4, shadcn/ui. pnpm 9 workspaces and Turborepo. Tests: Jest (API), Vitest (UI).

## Layout
| Path | Contents |
|---|---|
| `apps/api` | NestJS API: bootstrap, module wiring |
| `apps/backoffice` | Staff UI |
| `packages/base` | Feature modules and migrations |
| `packages/core` | Shared DTOs, guards, decorators |
| `packages/contracts` | Port interfaces for external systems |
| `packages/ui` | Shared React components |

`apps/web` and `apps/admin` are intentionally empty in the MVP.

Running each app: [apps/api/README.md](apps/api/README.md) and [apps/backoffice/README.md](apps/backoffice/README.md). Deploying the dev environment (Vercel and Render): [docs/deployment.md](docs/deployment.md).

## Commands
```
corepack enable
pnpm install
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

`pnpm dev` runs the shared packages in watch mode (`tsc --watch`) next to `next dev`. The apps import `packages/*` from their built `dist`, so without it an edit under `packages/` does not show until you run `pnpm build` (or `pnpm --filter <package> build`). The API still runs from a build: `pnpm --filter @whitebank/api start`.

Tests that need a database read `DATABASE_URL` and empty its tables, so they refuse to run unless the database name contains `test` (for example `whitebank_lending_test`). Use a throwaway database; CI uses `whitebank_test`.

On Windows, clone close to the drive root (for example `C:\src`). pnpm's deep folder names can exceed the 260-character path limit, which makes Vitest fail to start (MAX_PATH).

## Docs
- [docs/PLAN.md](docs/PLAN.md): slices, priorities, definition of done
- [docs/ROADMAP.md](docs/ROADMAP.md): every PRD requirement assigned to a phase
- [docs/acceptance/](docs/acceptance/): acceptance criteria
- [docs/architecture.md](docs/architecture.md): diagrams, money and idempotency, limitations
- [docs/assumptions.md](docs/assumptions.md), [docs/STATUS.md](docs/STATUS.md), [docs/adr/](docs/adr/)

## Working here
Read [AGENTS.md](AGENTS.md) and [CONTRIBUTING.md](CONTRIBUTING.md). The workflow is spec-driven with OpenSpec: `/plan-change` then `/ship-change`, with independent reviews, and a human merges.

All data is synthetic. Nothing here processes real money or personal data.
