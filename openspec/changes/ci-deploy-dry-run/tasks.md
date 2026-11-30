## 1. Workflow

- [ ] 1.1 Add the step to `.github/workflows/ci.yml` between the build and the test tasks: create `whitebank_deploy`, build the API, run `migrate.js run` and `seed.js` with `NODE_ENV=production` and `ALLOW_DEMO_SEED=true`, then run both again and grep for the no-op messages. Split the existing `run` block so the tests still run after it.
- [ ] 1.2 Reproduce the step locally against a scratch Postgres database of its own (not `whitebank_test`, not a shared one) and record the output. Covers: fresh database passes; second run is a no-op.
- [ ] 1.3 Prove the failure scenarios locally: a migration that throws and a seeder that throws each make the step exit non-zero (temporary edit, reverted). Prove a second run that applies something fails the grep.
- [ ] 1.4 Confirm the tests still pass against `whitebank_test` after the dry run (scenario "Tests are unaffected").

## 2. Docs

- [ ] 2.1 `docs/deployment.md`, section "Migrations and seeds": state that CI dry-runs both on a throwaway database, and that Render-specific behaviour (SSL, wake, retries) is covered only by the smoke test.
- [ ] 2.2 Run `node --test "scripts/*.test.mjs"` and `node scripts/check-deploy-config.mjs`; neither should change.
