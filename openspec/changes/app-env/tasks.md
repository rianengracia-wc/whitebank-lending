## 1. Contracts and config

- [ ] 1.1 `packages/core`: add `appEnv: 'dev' | 'staging'` to `AppConfig` and `APP_ENV` to the schema (enum, default `dev`, required when `NODE_ENV` is `production`); keep `loadDatabaseConfig` unchanged. Tests: production without it and with `prod` fail naming `APP_ENV` and not the value; development defaults to `dev` (spec: the API names its environment). Update the whole-config `toEqual` in `config.spec.ts`.

## 2. API health stays as it is

- [ ] 2.1 `apps/api/src/health/health.spec.ts`: add a test that with `APP_ENV` `staging` the body keeps exactly `status` and `database`, database up and down (scenario: health still returns only status fields). H1, H2 and H5 stay as they are. No change to `health.controller.ts`.

## 3. Console

- [ ] 3.1 `apps/backoffice/lib/server.ts`: add `appEnv()`, make `apiBaseUrl()` throw in production when `API_BASE_URL` is missing, and add `assertConsoleEnv()` that throws naming the missing setting; development defaults stay. Pure-function tests for each scenario of the refuse-to-run requirement.
- [ ] 3.2 `app/layout.tsx` calls `assertConsoleEnv()` outside any try before reading the user or tenant, and renders a small label component (in `components/`) for the signed-in shell and the sign-in page, taking the name as a prop. Tests: the assertion error reaches the layout and is not swallowed by `fetchCurrentUser` or `fetchTenantSettings`; the label shows on both branches. Existing callers keep their behaviour: add a test per caller (`fetchCurrentUser`, `fetchTenantSettings`, the session route, the BFF route) that with `apiBaseUrl` throwing they still return null, default settings or a 502 as today. Shape the label placement against `DESIGN.md` and `web-conventions`; check 375 px and 1920 px.

## 3b. Deploy config

- [ ] 3b.1 `render.yaml`: nest the current database and service unchanged under `projects > whitebank > environments > dev` and add `APP_ENV: dev`; `.env.example` gains `APP_ENV=dev` with a comment.
- [ ] 3b.2 `scripts/check-deploy-config.mjs` and its test: read environments, require each to set `APP_ENV` to its own name, keep every existing check. Tests: dev passes; a block without `APP_ENV` fails naming the environment; a block naming the wrong environment fails; update the fixtures and the pinned-shape test only where nesting changes it.
- [ ] 3b.3 `apps/backoffice/vercel.json`: build `develop` and `staging`; extend the test.

## 4. Docs

- [ ] 4.1 `docs/deployment.md`: per-environment table, add-an-environment recipe (the `render.yaml` block, `APP_ENV`, the Vercel branch, the Vercel variables `API_BASE_URL` and `APP_ENV`), add `APP_ENV` to the settings tables, update the troubleshooting row for the missing-setting console error, say the Vercel `APP_ENV` must be set before the first deploy of this change.
- [ ] 4.2 `apps/api/README.md`: add `APP_ENV` to the settings table.
- [ ] 4.3 Name in the runbook what is unverified about Render (repeated names, per-environment overrides, one file applied twice, offline validation).

## 5. Verify

- [ ] 5.1 Run the narrow gate on your own database; run `node --test "scripts/*.test.mjs"` and `node scripts/check-deploy-config.mjs`; run the CI "Deploy dry run" commands locally against a scratch database.
- [ ] 5.2 Real-API walkthrough of the console with `APP_ENV` set, then with it unset in production mode, then with `API_BASE_URL` unset in production mode.
