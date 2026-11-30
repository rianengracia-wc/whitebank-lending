# Proposal

Ticket: none. Deployment tooling, no PRD requirement (LND-*).

## Why

Nothing in the code or the deploy files says which environment a deployment is. `NODE_ENV` is `production` on every hosted environment, so it cannot tell dev from staging. The dev environment is hard-coded in `render.yaml` (`-dev` names, `branch: develop`, a flat layout) and in `apps/backoffice/vercel.json` (`ignoreCommand` builds only `develop`). Adding a staging environment later would mean restructuring the deploy files, not appending to them. A missing `API_BASE_URL` on the console silently falls back to `http://localhost:3001` and shows "The service is not reachable".

## What Changes

- New setting `APP_ENV` (`develop` or `staging`) names the environment. The API requires it in production mode and fails fast naming the setting. `/health` is unchanged: ADR-003 R1 limits it to status fields, so the environment name is shown by the console label, not by the API.
- The staff console requires `APP_ENV` and `API_BASE_URL` in production mode (no localhost fallback there), checks them once in the root layout so a missing value shows an error instead of being swallowed by the callers, reads them on the server only, and shows a small environment label.
- `render.yaml` is restructured into `projects > whitebank > environments > develop`: the existing database and API service move in unchanged and gain `APP_ENV=develop`, so a later staging environment is one appended block.
- `scripts/check-deploy-config.mjs` understands the nested file and requires `APP_ENV` in every environment.
- `apps/backoffice/vercel.json` builds `develop` and `staging` instead of only `develop`.
- `docs/deployment.md` gets a per-environment table and an add-an-environment recipe, including the Vercel dashboard steps.
- Not in this change: creating staging, a staging Vercel project, any change to `ALLOW_DEMO_SEED` or `DEMO_MODE`.

## Capabilities

### Modified Capabilities
- `platform-health`: the API names its environment and refuses to start in production without it; `/health` keeps returning only status fields.
- `backoffice-shell`: the console shows which environment it is and refuses to run in production without its environment and API address.
- `dev-deployment`: the deploy configuration is organised per environment and every environment must name itself.

## Impact

`packages/core` (config), `apps/api` (module options, no health change), `apps/backoffice` (server helper, layout), `render.yaml`, `apps/backoffice/vercel.json`, `.env.example`, `scripts/check-deploy-config.mjs` and its test, `docs/deployment.md`. F1, F2 and F6 behaviour is untouched. No migration. No AGENTS.md or ADR edit.
