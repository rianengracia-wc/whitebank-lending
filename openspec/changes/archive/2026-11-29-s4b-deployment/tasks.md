## 1. Contracts and checks first

- [x] 1.1 Define in `scripts/check-deploy-config.mjs` the pure function `checkDeployConfig({ envExample, renderYaml, runbook })` returning an array of problem strings (empty = pass), and in `scripts/smoke.mjs` the exported helpers `parseCookie(setCookieHeaders)`, `createChecks()` (records ok and FAIL lines, skips the rest of a flow after a failure) and `readTargets(env)` (returns `{ webUrl, apiUrl }` or throws naming the missing setting). Constants for the three flows (applicant ids, amounts, tenors, expected statuses and row counts) in one block at the top of `smoke.mjs`.
- [x] 1.2 Read the exact request and response shapes the smoke test uses from `packages/core/src/shared/dto.ts` and the module READMEs (applications, recommendations, approvals, booking, compliance), and the BFF allow-list in `apps/backoffice/app/api/bff/[...path]/route.ts`; if a route the walk needs is not allow-listed, record it as a spec gap in design.md instead of editing the BFF.
- [x] 1.3 From a clean checkout, run the exact Render build command from design decision 1 and confirm `apps/api/dist/main.js`, `apps/api/dist/migrate.js`, `apps/api/dist/seed.js` and `packages/base/dist/migrations/*.js` exist, and that `NODE_ENV=production pnpm install --frozen-lockfile --prod=false` leaves typescript and turbo usable.
- [x] 1.4 Define in `packages/base/src/seed.ts` the ordered list of named seeders (`reference-data`, `demo-users`, `demo-applicants`) as `{ name, run(manager) }` entries and the new signature `seed(dataSource): Promise<string[]>` (names it ran), before moving any code.
- [x] 1.5 Read how `packages/base/src/test-support/index.ts` (`TABLES`, `resetAndSeed`), `schema.spec.ts` and every other caller of `seed(` use the seed (grep), and list what must change so each suite still starts from the seeded state; `seeders` goes in the truncate list.

## 2. Seeders table and tracked seed (packages/base, apps/api)

- [x] 2.1 Migration `<timestamp after 1764001000000>_seeders.ts`: `CREATE TABLE seeders (name text PRIMARY KEY, ran_at timestamptz NOT NULL DEFAULT now())`, `down` drops it. Name and class follow the existing migrations. Confirm that the compiled `dist/migrations` picks it up.
- [x] 2.2 Split `seed()` into the three named seeders without changing any value or statement (each keeps `ON CONFLICT DO NOTHING`, the v2 `now() + interval '1 second'` stays); `seed()` keeps the production guard at the top (before touching the database), then in one transaction records each seeder name with `INSERT ... ON CONFLICT DO NOTHING RETURNING name` and runs it only when a row came back; returns the names it ran.
- [x] 2.3 Add `seeders` to `TABLES` in `packages/base/src/test-support/index.ts` and adjust any suite that breaks because of the split.
- [x] 2.4 `apps/api/src/seed.ts` prints `Seeded: <names>` or `No seeders to run.` (no other output change; still never prints the URL).
- [x] 2.6 `apps/api/README.md`: add a migrations and seed rules section per design decision 4b (nullable or default plus backfill, check data before a constraint, `down` undoes `up`, insert-only seeders, a changed value is a new seeder) and point to the tests in 3.8 to 3.10.
- [x] 2.5 `apps/api/README.md` seed section: the `seeders` table, how to add a seeder (append one entry), that an edited seeder is not rerun, and `SELECT name, ran_at FROM seeders` as the check.

## 3. Tests for the seeders (one per Scenario, named with the requirement)

- [x] 3.1 First seed: empty `seeders`, run, three rows in order, users, product, rule sets and personas exist (the existing assertions stay green).
- [x] 3.2 Second seed is a no-op: run twice, nothing returned the second time, row counts and `ran_at` unchanged.
- [x] 3.3 A new seeder runs once: add a test-only seeder to the list through an injectable list argument, run twice, it runs once and the earlier ones never again.
- [x] 3.4 Database seeded before tracking: insert the seed rows, empty `seeders`, run: no row changes, three names recorded.
- [x] 3.5 A failing seeder leaves no record: a seeder that throws after an insert rolls back its rows and its `seeders` row, and `seed()` rejects.
- [x] 3.6 Production guard stays: the existing `seed.guard.spec.ts` stays green unchanged.
- [x] 3.8 Newest migration over existing data: with a seeded tenant and applications in several statuses present, undo the newest migration and re-apply it; assert no row lost or changed and that columns it adds to existing tables are filled for every row (in `schema.spec.ts`).
- [x] 3.9 Fresh and upgraded schemas match: list tables, columns and constraints from `information_schema` after a fresh migrate and after undo and redo of the newest migration over data; assert equal.
- [x] 3.10 Seed on a populated database: create an application and a user through the test helpers, run the seed, assert the application and user are unchanged and only missing seed rows were added.
- [x] 3.7 Run `pnpm --filter @whitebank/base --filter @whitebank/api test` against a local test database (name contains "test") and confirm every existing suite is still green.

## 4. Deployment files

- [x] 4.1 `render.yaml` at the repo root: database (`free`, `postgresMajorVersion: "16"`, `ipAllowList: []`) and web service (`runtime: node`, `free`, `singapore`, `branch: develop`, `autoDeploy: true`, build command, `startCommand: sh scripts/render-start.sh`, `healthCheckPath: /health`, env: `NODE_ENV=production`, `NODE_VERSION=22`, `JWT_SECRET` generated, `DATABASE_URL` from the database, `ALLOW_DEMO_SEED=true`, `DEMO_MODE=false`, the three `PORT_*` defaults). Names `whitebank-api-dev` and `whitebank-db-dev`. No `PORT` (Render injects it).
- [x] 4.2 `scripts/render-start.sh`: five migration attempts three seconds apart, exit 1 if none succeeds; then `node apps/api/dist/seed.js` (exit 1 on failure); then `exec node apps/api/dist/main.js`. Prints attempt numbers, never the database URL. Mark executable in git.
- [x] 4.3 `apps/backoffice/vercel.json` per design decision 7 (only `develop` builds, install and build commands, `sin1`).
- [x] 4.4 Check `git diff --stat develop` lists only the paths allowed by the "Only the seed changes" Scenario plus files under `scripts/`, `docs/`, `openspec/`, `render.yaml` and `apps/backoffice/vercel.json`.

## 5. Tests for the deployment scripts

- [x] 5.1 `scripts/check-deploy-config.test.mjs`: all settings declared passes; a setting only in `.env.example` fails and is named; a setting covered by the runbook table only passes; `sync: false` on `JWT_SECRET` fails; a credentialed URL in `render.yaml` fails; the real `.env.example`, `render.yaml` and `docs/deployment.md` pass together.
- [x] 5.2 `scripts/smoke.test.mjs`: `readTargets` without `WEB_URL` throws naming it, with both returns them without a trailing slash; `parseCookie` extracts `wb_session`; a failed check sets exit code 1 and skips the rest of its flow; wake-up polling gives up after its bound and succeeds when a fake `fetch` answers on the third try (injected `fetch` and `sleep`); an unexpected status prints step, status and `detail`.
- [x] 5.3 A test that `render.yaml` and the runbook contain no credentialed connection string, that `render.yaml` has `healthCheckPath: /health`, `ipAllowList: []` and the `scripts/render-start.sh` start command, and that the start script runs migrate, then seed, then main in that order.
- [x] 5.3a Static assertions in the task 5.3 test: the README has the migration and seeder rules heading (Scenario: Rule is written down); `docs/deployment.md` has a free-tier section naming the cold start, the database expiry and the recovery (Scenario: Operator reads limits); `render-start.sh` runs no step by hand for a new migration or seeder (Scenario: A merged slice adds a migration, with 3.8 and 3.9).
- [x] 5.4 Run `node --test "scripts/*.test.mjs"` (the CI step) and confirm every test passes.

## 6. Smoke script

- [x] 6.1 Implement `scripts/smoke.mjs`: target check, wake-up polling (up to 120 s, `/health` then `/login`), health body, six sign-ins through `POST /api/session` with a per-user cookie jar and role check, unsigned redirect check, marco 403 check, then F1, F2 and F6 through `/api/bff/...` per design decisions 9 to 11; one output line per check; exit 1 on any failure; hint on 409 at intake (design decision 10).
- [x] 6.2 Never print tokens, cookies or the demo password; print only the status, step name and problem `detail`.

## 7. Verify locally (manual test, no push)

- [x] 7.1 Against a fresh local database: run `sh scripts/render-start.sh` (with `DATABASE_URL`, `JWT_SECRET` and `NODE_ENV=production`, `ALLOW_DEMO_SEED=true`): migrations, then "Seeded: reference-data, demo-users, demo-applicants", then the API listens and `GET /health` answers 200. `SELECT name, ran_at FROM seeders` shows three rows.
- [x] 7.2 Start it again: "No seeders to run." and the `ran_at` values are unchanged. Run it with an unreachable database: it exits 1 after five attempts and the API does not listen. Run it with `ALLOW_DEMO_SEED` unset and `NODE_ENV=production`: it refuses.
- [x] 7.3 Check the database seeded by hand before this change (a copy of an existing local dev database): the first tracked run changes no row and records the names.
- [x] 7.4 Start the console with `API_BASE_URL=http://localhost:3001`, build and start, run `WEB_URL=http://localhost:3000 API_URL=http://localhost:3001 node scripts/smoke.mjs`: every check passes, exit 0; run it a second time and it passes again; stop the API and it fails with exit 1.
- [ ] 7.5 `curl -i -H "Origin: https://example.com" localhost:3001/health` returns no `Access-Control-Allow-Origin` (done: no `Access-Control` header at all); one signed-in browser session shows no request leaving the console's origin (NOT done yet: do it in the real-API walkthrough on the deployed URLs, wave 4, with the browser network tab).
- [x] 7.6 Run `pnpm lint`, `pnpm typecheck`, `pnpm build` and `pnpm test` for the touched packages and confirm green.

## 8. Runbook

- [x] 8.1 `docs/deployment.md`: what is deployed and the diagram of the two sides and the BFF; user steps (section 9, numbered); setting tables for Render and Vercel (name, required, value or source, secret yes or no, `.env.example` names in backticks so the drift guard passes); how seeding works (automatic, tracked in `seeders`, how to read it, adding a seeder, edited seeders are not rerun); same-origin and CORS; smoke test usage and expected output; redeploy after a merge (automatic, manual, checklist for a new migration, seeder, setting or console route, and the S3b, S10a and S9a slices by name); free-tier limits (cold start, database expiry, one free database per workspace, recovery = recreate the database and redeploy, the start command reseeds; "verify these numbers in the dashboard"); the `DEMO_MODE` step before the video; troubleshooting (build fails on devDependencies, health 503, 502 from the console, 409 at smoke intake, cookie not set, Vercel sign-in page instead of the console).
- [x] 8.2 Run `node scripts/check-deploy-config.mjs` and confirm it passes against the real files.

## 9. User steps (stop here and hand to the user; the agent does none of them)

Written into `docs/deployment.md` and listed in the final message of the apply workflow.

1. Merge this change into `develop` (Render reads `render.yaml` from the branch). The agent does not push or merge.
2. In Render: New, Blueprint, connect the GitHub repository, branch `develop`, accept the plan. Wait for the database and the `whitebank-api-dev` service to be live (the first start runs the migrations and the seed by itself); note the service URL (`https://whitebank-api-dev-xxxx.onrender.com`).
3. In the Render dashboard, open the database, note its expiry date, and write it down. Optional check: `GET <service url>/health` answers 200.
4. In Vercel: Add New, Project, import the same repository. Set Root Directory `apps/backoffice`, keep "Include source files outside of the Root Directory" on, set Node.js Version 22.x, leave the Production Branch as `main` (never deployed; this is the dev environment), and in Settings, Deployment Protection turn Vercel Authentication off for Preview so the smoke test and reviewers reach the console. Framework preset Next.js; install and build commands come from `apps/backoffice/vercel.json`.
5. In Vercel project settings, Environment Variables: add `API_BASE_URL` = the Render service URL from step 2 (no trailing slash) for the Preview environment only. Redeploy `develop`; the console URL is the stable branch URL on the project's Domains tab.
6. Run the smoke test: `WEB_URL=https://<project>-git-develop-<team>.vercel.app API_URL=https://whitebank-api-dev-xxxx.onrender.com node scripts/smoke.mjs`. Expect every line `ok` and exit 0. Tell the agent the result (or paste the failing lines).
7. Optional before the video: set `DEMO_MODE=true` on the Render service, and set it back to `false` afterwards.

## 10. After the user confirms the deployment

- [x] 10.1 `docs/STATUS.md`: the S4b row is "In test" with links to the runbook, this change and the tests. It is NOT Done: nothing is deployed or verified on Render and Vercel yet; set it Done after the real-URL smoke run (user steps, section 9).
- [x] 10.1a (resolved without edits: the `submission-deliverables` scenario requires the notes to list deployment as held, which stays true until the deployment is verified; update the notes and add the MODIFIED delta in the follow-up that sets STATUS to Done) Update `docs/submission/design-notes.md` part 7 so deployment is no longer listed as held (it states the dev environment on Vercel and Render and links `docs/deployment.md`), and add a MODIFIED delta for the `submission-deliverables` requirement that names deployment as a held item, then run `node scripts/check-deliverables.mjs`.
- [x] 10.2 Add one link to `docs/deployment.md` in `README.md`.
- [x] 10.3 (nothing to record yet) Record the deployed URLs in the PR description only if the user wants them public; never in a committed file.
- [x] 10.4 `/spec-review`, then `/code-review`; archive the change.
