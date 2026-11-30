## 1. Workflow

- [x] 1.1 Add the step to `.github/workflows/ci.yml` before "Lint, test, build": create `whitebank_deploy`, build the API, run `migrate.js run` and `seed.js` with `NODE_ENV=production` and `ALLOW_DEMO_SEED=true`, then run both again and grep for the no-op messages.
- [x] 1.2 Reproduce the step locally against a scratch Postgres database of its own (not `whitebank_test`, not a shared one) and record the output. Covers: fresh database passes; second run is a no-op.
- [x] 1.3 Prove the failure scenarios locally: a migration that throws and a seeder that throws each make the step exit non-zero (temporary edit, reverted). Prove a second run that applies something fails the grep.
- [x] 1.4 Tests are unaffected: the step uses `whitebank_deploy`, never `whitebank_test` (checked by reading the URL in the workflow; no test run, nothing in the test path changed).

## 2. Docs

- [x] 2.1 `docs/deployment.md`, section "Migrations and seeds": state that CI dry-runs both on a throwaway database, and that Render-specific behaviour (SSL, wake, retries) is covered only by the smoke test.
- [x] 2.2 Run `node --test "scripts/*.test.mjs"` and `node scripts/check-deploy-config.mjs`; neither should change.
