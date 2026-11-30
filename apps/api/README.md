# @whitebank/api

NestJS 11 API: sign-in and roles, applications and decisions, booking, and `GET /health`. Routes are listed in `packages/base/src/*/README.md`; request ids and structured request logs on every call.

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

## Auth, roles and errors

Every route is closed unless marked `@Public()`; the only open routes are `POST /auth/login` and `GET /health`. Tokens are HS256 JWTs signed with `JWT_SECRET`, valid for 8 hours.

```bash
pnpm --filter @whitebank/api seed   # once, after migration:run: creates the four demo users
TOKEN=$(curl -s -X POST localhost:3001/auth/login -H 'content-type: application/json' \
  -d '{"username":"paolo","password":"Demo#2026"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')
curl -H "Authorization: Bearer $TOKEN" localhost:3001/auth/me   # {"id":...,"username":"paolo","fullName":"Paolo Tan","role":"loan_officer"}
```

Demo users (all with password `Demo#2026`): `paolo` loan_officer, `rina` approver, `marco` loan_ops, `ella` loan_ops_supervisor. A wrong password and an unknown user get the same 401. Mark a route with `@Roles('loan_officer', ...)` (from `@whitebank/core`) to restrict it; a signed-in user with another role gets 403, and a signed-in user on a route with no `@Roles` also gets 403 (default-deny). `@Roles` is not a substitute for the service-layer rules (ADR-003).

Errors are `application/problem+json`: `{type: "about:blank", title, status, detail, instance, requestId, errors?}`. `requestId` equals the `X-Request-Id` response header. Statuses: 401 no or bad token, 403 wrong role, 404 unknown resource or route, 409 conflict (including a unique-constraint violation), 422 invalid input with `errors: [{field, message}]`, 500 generic (the real error is logged server side, without secrets).

Request logs hold the route pattern (for example `/applications/:id`, or `unmatched`), never the raw path, query string, body or headers.

## What the seed creates

`pnpm --filter @whitebank/api seed` runs the named seeders in `packages/base/src/seed.ts` (`reference-data`, `demo-users`, `demo-applicants`, `consent-texts`, in that order). Each runs once: its name is recorded in the `seeders` table (`name`, `ran_at`, like `migrations` for migrations) in the same transaction, so a second run prints `No seeders to run.` and changes nothing. `SELECT name, ran_at FROM seeders` shows what ran. Every row also has a fixed id and is inserted with `ON CONFLICT DO NOTHING`, so a database seeded before the table existed is recorded without any row changing. A seed value changed later does not update a row that already exists, and a seeder that already ran is never rerun: put new or changed data in a new seeder appended to the list. It refuses to run when `NODE_ENV=production` unless `ALLOW_DEMO_SEED=true`. The deployed API runs it at every start (see `docs/deployment.md`). It creates synthetic data only:

| Data | Rows |
|---|---|
| Product | Personal loan (PHP 20,000 to 500,000, 6 to 60 months, 12.00% a year) |
| Rule set v1 | knockouts, scorecard v1, bands, reason codes (S1) |
| Rule set v2 | v1 plus the referral triggers (thin file first), RF_THIN_FILE and the approver authority limits (Rina PHP 1,000,000.00); newest, so new applications pin it |
| Users | paolo (loan officer), rina (approver), marco (loan ops), ella (loan ops supervisor), password `Demo#2026` |
| Applicants and simulated customers | Maria Santos (F1) and Joel Reyes (F2, thin file) |
| Override reasons | OV_MITIGATING_FACTORS, OV_RELATIONSHIP, OV_POLICY_EXCEPTION, OV_DATA_CORRECTION, OV_OTHER |
| Tenant settings | WhiteBank version 1: name, default theme, en-PH, PHP, medium dates, Asia/Manila |

### Rules for migrations and seeders

Both must work on a fresh empty database and on one that already holds data from earlier versions (tests: `packages/base/src/schema.spec.ts` for the newest migration over data and the fresh versus upgraded schema, `seed.spec.ts` for the seeders).

- A new column on a table that may hold rows is nullable or has a default, and the same migration backfills existing rows (see `1764000002000_referral_and_approval.ts`).
- A new constraint or index first fixes or checks the rows that would violate it.
- `down` undoes `up`.
- A seeder is insert-only (`ON CONFLICT DO NOTHING`), never assumes the database is empty or already seeded, never updates or deletes, and a shipped seeder is never edited.

Known limitation: this reference data would be safer as migrations (versioned and tracked), and only the demo users and applicants would stay in the seed.

## Settings

Read from the environment, or from `.env` in `apps/api` or the repo root (variables already set win). See `.env.example`.

| Name | Required | Default | Meaning |
|---|---|---|---|
| `DATABASE_URL` | yes | none | PostgreSQL connection string |
| `JWT_SECRET` | yes | none | Signs session tokens (at least 32 characters; the `.env.example` placeholder is refused when `NODE_ENV=production`) |
| `ALLOW_DEMO_SEED` | no | unset | Must be `true` to run the seed when `NODE_ENV=production` |
| `ALLOW_MIGRATION_REVERT` | no | unset | Must be `true` for `migration:revert` |
| `PORT` | no | 3001 | HTTP port |
| `APP_ENV` | in production | `develop` | Names the deployment: `develop` or `staging`. Required when `NODE_ENV=production`; any other value stops the API |

A missing `DATABASE_URL` or `JWT_SECRET`, or a missing or unknown `APP_ENV` in production, stops the API with an error naming it.

## Migrations

Data source and the `migrations/` folder live in `packages/base`. Build first (`pnpm build`).

```bash
pnpm --filter @whitebank/api migration:run       # applies pending migrations; prints "No migrations to apply." when up to date
ALLOW_MIGRATION_REVERT=true pnpm --filter @whitebank/api migration:revert   # refused (exit 1) unless the variable is exactly "true"
pnpm --filter @whitebank/api migration:generate src/migrations/Name   # TypeORM CLI; run from apps/api, then move the file into packages/base/src/migrations
```

An unreachable database exits non-zero with "Could not reach the database".

## Tests

```bash
pnpm --filter @whitebank/api test
```

Tests that need a real database (H1, D8, one forFeature check) use `DATABASE_URL`. Without it they are skipped with a console warning, unless `CI=true`, where they fail. The "database down" tests use a closed port and run anywhere.
