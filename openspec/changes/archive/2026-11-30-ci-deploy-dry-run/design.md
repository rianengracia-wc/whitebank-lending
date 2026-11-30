## Context

Read, not assumed: `.github/workflows/ci.yml` (one job, Postgres 16 service with `whitebank_test`, tests run `--concurrency=1` on that one database; build and tests are filtered by `scripts/ci-scope.mjs`); `scripts/render-start.sh` (migrate with retries, then seed, then serve); `render.yaml` (`NODE_ENV=production`, `ALLOW_DEMO_SEED=true`, build `pnpm turbo run build --filter=@whitebank/api...`); `apps/api/src/migrate.ts` and `seed.ts` (print `Applied: ...` / `No migrations to apply.` and `Seeded: ...` / `No seeders to run.`; exit 1 on failure); `packages/base/src/seed.guard.spec.ts` and `seed.ts` (seed refuses production mode without `ALLOW_DEMO_SEED`). Unverified: that the first dry run on an empty database passes in CI; the task checks it locally.

## Goals / Non-Goals

**Goals:** catch a failing or non-repeatable migration or seeder on the pull request, using the same compiled entrypoints and mode as Render.

**Non-Goals:** Render-specific behaviour (managed-database SSL, wake delay, the retry loop), the live deploy (`scripts/smoke.mjs`), any change to `render.yaml`, `render-start.sh` or the existing test tasks.

## Decisions

1. **Separate database `whitebank_deploy`.** The Postgres service creates only `whitebank_test`, and the test tasks share it and may assume it is empty, so the step creates a second database with `psql` and never seeds the test one.
2. **Build the API inside the step** with `pnpm turbo run build --filter=@whitebank/api...`, as Render does. The earlier build is filtered by `ci-scope.mjs`, so `apps/api/dist` can be missing on a backoffice-only pull request. The later filtered build then reuses Turbo's cache.
3. **Unconditional, not scoped.** This is a deliberate exception to "CI runs only the packages a change touches". Runs on every pull request; it costs seconds and a scope rule could skip it exactly when `packages/base` changes. Step order: before "Lint, test, build", so the tests run after the dry run and no existing block needs splitting.
4. **Second pass asserts the no-op messages** with `grep -q 'No migrations to apply'` and `grep -q 'No seeders to run'`, matching `docs/deployment.md`. The messages are printed by `migrate.ts` and `seed.ts`; reword them and this step must change with them.
5. **Production mode** (`NODE_ENV=production`, `ALLOW_DEMO_SEED=true`) so the seed guard path Render takes is the one tested.

## Risks / Trade-offs

- A message reword breaks the grep; the failure names it.
- CI gains a few seconds per pull request.
- Does not prove the Render managed database accepts the migration (SSL, version); only the smoke test does.
