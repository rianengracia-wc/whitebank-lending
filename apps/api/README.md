# @whitebank/api

NestJS 11 API. S0 provides only `GET /health`, request ids and structured request logs.

## Run

Requires Node 22+, pnpm and a PostgreSQL reachable by `DATABASE_URL`.

```bash
pnpm install
cp .env.example .env          # repo root; ignored by git
pnpm --filter @whitebank/api build   # also builds @whitebank/core and @whitebank/base first via turbo, or run: pnpm build
pnpm --filter @whitebank/api start   # or start:dev (ts-node)
curl -i http://localhost:3001/health # 200 {"status":"ok","database":"up"}
```

If the database is down the API still starts; `/health` returns 503 `{"status":"degraded","database":"down"}` and the API retries the connection every 5 s.

## Settings

Read from the environment, or from `.env` in `apps/api` or the repo root (variables already set win). See `.env.example`.

| Name | Required | Default | Meaning |
|---|---|---|---|
| `DATABASE_URL` | yes | none | PostgreSQL connection string |
| `PORT` | no | 3001 | HTTP port |

A missing `DATABASE_URL` stops the API with an error naming it.

## Migrations

Data source and the `migrations/` folder live in `packages/base`. Build first (`pnpm build`).

```bash
pnpm --filter @whitebank/api migration:run       # prints "No migrations to apply." when empty
pnpm --filter @whitebank/api migration:revert
pnpm --filter @whitebank/api migration:generate src/migrations/Name   # TypeORM CLI; run from apps/api, then move the file into packages/base/src/migrations
```

An unreachable database exits non-zero with "Could not reach the database".

## Tests

```bash
pnpm --filter @whitebank/api test
```

Tests that need a real database (H1, D8, one forFeature check) use `DATABASE_URL`. Without it they are skipped with a console warning, unless `CI=true`, where they fail. The "database down" tests use a closed port and run anywhere.
