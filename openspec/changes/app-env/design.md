## Context

Read, not assumed:
- `packages/core/src/config.ts`: one zod schema (`DATABASE_URL`, `PORT`, `JWT_SECRET`, `DEMO_MODE`, the `PORT_*` settings, optional `NODE_ENV`), a `superRefine` that rejects the `change-me` secret in production, and `failNaming`, which lists setting names only. `loadConfig` returns an `AppConfig`; `loadDatabaseConfig` reads only the database setting for migrations and the seed. `config.types.ts` holds `AppConfig`.
- `apps/api/src/main.ts` copies `AppConfig` fields into `AppModule.register(...)` options; `AppModuleOptions` (`app.module.ts:31`) lists `jwtSecret`, `demoMode` and others; `test-utils.ts` builds test options by hand.
- `apps/api/src/health/health.controller.ts` returns `{ status: 'ok', database: 'up' }` (200) or `{ status: 'degraded', database: 'down' }` (503) from `HealthService.isDatabaseUp()`; `health.spec.ts` H1, H2 assert those bodies and H5 asserts the keys are exactly `database` and `status`. ADR-003 R1 (line 9) restricts health to status fields.
- `scripts/smoke.mjs` reads `/health` field by field (`h.status`, `h.database`), so an extra field does not break it.
- `apps/backoffice/lib/server.ts:6`: `apiBaseUrl()` returns `process.env.API_BASE_URL ?? 'http://localhost:3001'` and is the only reader of `API_BASE_URL` found in `app/`, `lib/`, `proxy.ts` and `next.config.mjs`. `app/layout.tsx` renders `StaffShell` for a signed-in user and a bare `main` for the sign-in page. `app/api/session/route.ts` sets the cookie `secure` from `NODE_ENV`.
- `render.yaml`: flat `databases:` and `services:`, resources `whitebank-db-dev` and `whitebank-api-dev`, `branch: develop`, one region on both.
- `scripts/check-deploy-config.mjs`: checks every `.env.example` setting is in `render.yaml` or the runbook (by the regex `key:\s*NAME`), `JWT_SECRET` is generated, and no credentialed URL appears. Its test also pins the `render.yaml` shape: two `region:` lines in one region, `healthCheckPath`, `ipAllowList: []`, the start command, and `key: ALLOW_DEMO_SEED` followed by `value: "true"`.
- `apps/backoffice/vercel.json`: `ignoreCommand` is `[ "$VERCEL_GIT_COMMIT_REF" != develop ] || git diff --quiet ...`; its test matches `/VERCEL_GIT_COMMIT_REF.*develop/`.
- Existing specs: `platform-health` ("No configuration leaks" says the body holds only the status fields), `backoffice-shell`, `dev-deployment` ("Every setting is declared for deployment", "Deploying does not change application behaviour").

Not read, so unverified: the body of `StaffShell` (where the label fits at 375 px); whether any backoffice test sets `NODE_ENV=production`; whether `check-deploy-config.mjs` is also run in CI outside `scripts/*.test.mjs` (CI runs the tests, which read the real files).

Render facts (https://render.com/docs/blueprint-spec, read): a file may define `projects > environments > services | databases | envVarGroups`; root-level resources keep the environment they already have, and defining one in an environment's list moves it. Unverified, because the page does not say: whether a name may repeat across environments, per-environment overrides for named environments, applying one file twice for two environments, and whether the Render CLI can validate a file offline. Render shows a preview before Apply, which is where a wrong shape would show.

## Goals / Non-Goals

**Goals:**
- A named environment (`APP_ENV`) the API, `/health` and the console all know.
- `render.yaml` and `vercel.json` shaped so staging is an added block, not a restructure.
- Production fails fast and visibly on a missing environment name or API address.

**Non-Goals:**
- Creating staging, a staging Vercel project or a second database.
- Changing `ALLOW_DEMO_SEED` or `DEMO_MODE`.
- A production environment name: the enum is `develop | staging` and a later change extends it.
- Per-environment blueprint files.

## Decisions

1. **`APP_ENV` is an enum `develop | staging`, required only in production mode, default `develop` otherwise.** Local development and every existing test (`NODE_ENV` unset or `test`) need no change. In production a missing or unknown value fails through the existing `failNaming`, so the message names the setting and never the value.
2. **It travels as config only:** `AppConfig.appEnv` (`config.types.ts`), validated in `loadConfig`. Nothing downstream needs it today, so `AppModuleOptions`, `main.ts` and `testAppOptions` do not change; the API only fails fast on a bad value. `loadDatabaseConfig` is untouched, so migrations and the seed need no `APP_ENV`. Existing test that changes: `packages/core/src/config.spec.ts` "defaults PORT to 3001 and reads the settings" (`toEqual` on the whole config).
3. **`/health` does not change.** ADR-003 R1 (`docs/adr/003-backend-enforced-permissions.md`, line 9) says "Health returns only status fields (no configuration, credentials or personal data)", `.claude/agents/rules-auditor.md` enforces it, and `health.spec.ts` H5 pins the keys to `['database','status']`. The environment name is shown by the console label instead. No ADR edit, no `health.spec.ts` change, none of the README or architecture health text changes. A test is added that `/health` keeps exactly `status` and `database` with `APP_ENV=staging`.
4. **Console: one assertion in the root layout, helpers throw.** `lib/server.ts` gains `appEnv()` and a stricter `apiBaseUrl()` that throws in production when `API_BASE_URL` is missing. Four callers use `apiBaseUrl()`: `fetchCurrentUser` (`lib/server.ts`) and `fetchTenantSettings` (`lib/tenant.ts`) wrap it in a bare `catch` and would swallow the error (sign-in page, default tenant); `app/api/session/route.ts:13` and `app/api/bff/[...path]/route.ts:47` turn a failed fetch into a 502 "not reachable". So the error must surface before them, and it must be rendered, not thrown: there is no `error.tsx` or `global-error.tsx` under `apps/backoffice/app/`, and Next omits a Server Component error's message from the browser in production builds, so a thrown error would reach the visitor as a generic failure. `lib/server.ts` gains a pure `consoleEnvProblem(env)` that returns the name of the first missing setting in production mode, or `null`. `app/layout.tsx` calls it after `getCurrentUser()` (which awaits `cookies()`, `lib/session.ts:7`) and, when it returns a name, renders a small `ConsoleEnvError` page (in `components/`, text only: "The console is misconfigured: `<NAME>` is not set") in place of the shell and the children. The callers keep their behaviour unchanged. The check runs after `cookies()` on purpose: `cookies()` is a dynamic API, so a build-time prerender (for example `/_not-found`, under `NODE_ENV=production`) cannot reach the check and cannot bake the error page into static output. This is the assumption task 5.1 tests with a real `next build` and `next start` with the settings unset; if it fails, the fallback is to run the check only when a request header exists (`headers()`). Both settings stay server-side: no `NEXT_PUBLIC_` prefix; the layout passes the name to the label as a prop.
5. **The label is rendered in `app/layout.tsx` for both branches (signed in and sign-in page),** so the sign-in page is labelled too. It renders only; the value comes from the server helper, so no `fetch` or logic enters a component (web-conventions).
6. **`render.yaml` nests the current content unchanged** under `projects: [{ name: whitebank, environments: [{ name: dev, databases, services }] }]` and adds `APP_ENV: develop`. Names stay suffixed (`-dev`, later `-staging`) because uniqueness across the file is documented and repeating is not.
7. **The check script reads environments.** It needs no YAML library: it splits the file at `- name:` entries under `environments:` with the same regex style as today, requires `key: APP_ENV` with the environment's own name in each block, and keeps its existing checks. Its test fixtures change to the nested shape; the pinned-shape test adjusts only what nesting changes (still two regions in one region, same health check, `ipAllowList`, start command, `ALLOW_DEMO_SEED`).
8. **`ignoreCommand` builds `develop` and `staging`:** `[ "$VERCEL_GIT_COMMIT_REF" != develop ] && [ "$VERCEL_GIT_COMMIT_REF" != staging ] || git diff --quiet ...`. For any other branch both tests are true and it exits 0 (skip); for `develop` or `staging` the diff decides, as today. Its test keeps the `develop` match and adds `staging`.
9. **Moving into `projects` when resources exist.** On a fresh Blueprint nothing exists to move. If the dev resources already exist in the workspace, Render applies the file to them by name and (per the docs) assigns them to the environment; check the preview before Apply.
10. **Rollout order.** `APP_ENV` is required in production, so the same pull request sets it in `render.yaml`, and the runbook says to set it in Vercel (Preview) before the console deploys, or the console shows the error from the spec.

11. **`dev-deployment` "Deploying does not change application behaviour" is MODIFIED to name the s4b-deployment change.** Its scenario lists the exact files of that one change's diff, so it cannot bind later changes; it has no test in the repo that reads it (the existing tests it names, `seed.spec.ts` and `schema.spec.ts`, are unaffected).

## Risks / Trade-offs

- The nested `render.yaml` shape is unproven against Render; mitigated by the Render preview before Apply and by keeping the content identical. If Render rejects it, revert the nesting only; the code part stands alone.
- A console deployed without `APP_ENV` or `API_BASE_URL` now shows an error instead of "The service is not reachable". The troubleshooting table in the runbook changes with it.
- The environment is visible to anyone who can open the console (the label), not through the API; accepted, it is not sensitive and the console is the only place a person looks.
- The enum excludes a production name; adding one is a one-line change plus a spec edit.
- The regex-based check is as loose as today's; a malformed file may pass. Accepted: Render's preview is the real validator.
