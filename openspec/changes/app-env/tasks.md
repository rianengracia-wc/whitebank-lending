## 1. Contracts and config

- [x] 1.1 `packages/core`: add `appEnv: 'develop' | 'staging'` to `AppConfig` and `APP_ENV` to the schema (enum, default `develop`, required when `NODE_ENV` is `production`); keep `loadDatabaseConfig` unchanged. Tests: production without it and with `prod` fail naming `APP_ENV` and not the value; development defaults to `develop` (spec: the API names its environment). Update the whole-config `toEqual` in `config.spec.ts`.

## 2. API health stays as it is

- [x] 2.1 `apps/api/src/health/health.spec.ts`: add a test that with `APP_ENV` `staging` the body keeps exactly `status` and `database`, database up and down (scenario: health still returns only status fields). H1, H2 and H5 stay as they are. No change to `health.controller.ts`.

## 3. Console

- [x] 3.1 `apps/backoffice/lib/server.ts`: add `appEnv()`, make `apiBaseUrl()` throw in production when `API_BASE_URL` is missing, and add the pure `consoleEnvProblem(env)` returning the first missing setting name in production mode or `null`; development defaults stay. Pure-function tests for each scenario of the refuse-to-run requirement.
- [x] 3.2 `app/layout.tsx`: after `getCurrentUser()`, when `consoleEnvProblem` returns a name, render a text-only `ConsoleEnvError` component (in `components/`) instead of the shell and children; otherwise render a small label component for the signed-in shell and the sign-in page, taking the name as a prop. Tests: the layout renders the error text naming the setting (not a throw) for each missing setting; the label shows on both branches; existing `ui-theming.test.tsx` still passes. Existing callers keep their behaviour: add a test per caller (`fetchCurrentUser`, `fetchTenantSettings`, the session route, the BFF route) that with `apiBaseUrl` throwing they still return null, default settings or a 502 as today. Shape the label placement against `DESIGN.md` and `web-conventions`; check 375 px and 1920 px.

- [x] 3.3 (added after code review) `packages/ui/src/app-shell.tsx`: optional `badge` slot in the sidebar and phone header, with a shell test; `StaffShell` passes it; `EnvLabel` is inline and token-styled; `ConsoleEnvError` is a heading plus text reading "<NAME> is missing or invalid".

## 3b. Deploy config

- [x] 3b.1 `render.yaml`: nest the current database and service unchanged under `projects > whitebank > environments > develop` and add `APP_ENV: develop`; `.env.example` gains `APP_ENV=develop` with a comment.
- [x] 3b.2 `scripts/check-deploy-config.mjs` and its test: read environments, require each to set `APP_ENV` to its own name, keep every existing check. Tests: develop passes; a block without `APP_ENV` fails naming the environment; a block naming the wrong environment fails; update the fixtures and the pinned-shape test only where nesting changes it.
- [x] 3b.2b (added after code review) the deploy check ignores comment lines and requires `APP_ENV` on every service of an environment; tests for a commented key, comments between key and value, and a second service.
- [x] 3b.3 `apps/backoffice/vercel.json`: build `develop` and `staging`; extend the test.
- [x] 3b.4 Extend `scripts/check-deploy-config.test.mjs` to assert the runbook has the environments table and the add-an-environment recipe naming the `render.yaml` block, `APP_ENV`, the Vercel branch and the variables `API_BASE_URL` and `APP_ENV` (scenario: the runbook explains how to add an environment). Write it before task 4.1.

## 4. Docs

- [x] 4.1 `docs/deployment.md`: per-environment table, add-an-environment recipe (the `render.yaml` block, `APP_ENV`, the Vercel branch, the Vercel variables `API_BASE_URL` and `APP_ENV`), add `APP_ENV` to the settings tables, update the troubleshooting row for the missing-setting console error, say the Vercel `APP_ENV` must be set before the first deploy of this change.
- [x] 4.2 `apps/api/README.md`: add `APP_ENV` to the settings table.
- [x] 4.3 Name in the runbook what is unverified about Render (repeated names, per-environment overrides, one file applied twice, offline validation).

## 5. Verify

- [x] 5.1 Run the narrow gate on your own database; run `node --test "scripts/*.test.mjs"` and `node scripts/check-deploy-config.mjs`; run the CI "Deploy dry run" commands locally against a scratch database.
- [x] 5.1b Real production build check, on your own ports: run `next build` for the console with `APP_ENV` and `API_BASE_URL` unset and confirm it succeeds and `/_not-found` is not prerendered as the error page; then `next start` with them unset and confirm a page shows the error text naming the setting; then with them set and confirm the normal page and label. If the build fails or the error page is baked in, apply the fallback in design decision 4 before going on.
- [x] 5.2 (done with HTTP requests and scripts/smoke.mjs through the console, not a browser: Playwright was unavailable) Real-API walkthrough of the console with `APP_ENV` set, then with it unset in production mode, then with `API_BASE_URL` unset in production mode.
