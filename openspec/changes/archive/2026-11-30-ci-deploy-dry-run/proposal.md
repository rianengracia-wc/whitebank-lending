# Proposal

Ticket: none. Process tooling, no PRD requirement.

## Why

Render runs `scripts/render-start.sh` (migrate, seed, serve) on every deploy and wake. A broken migration or seeder is only found there, after the squash-merge into `develop`; the old release keeps serving but the deploy stays failed. CI never runs the compiled `dist/migrate.js` or `dist/seed.js`, nor the seed in production mode (`ALLOW_DEMO_SEED`), nor a second run.

## What Changes

- CI gets one step that builds the API, then runs `apps/api/dist/migrate.js run` and `apps/api/dist/seed.js` against a separate throwaway database in production mode, then runs both again and requires the no-op messages.
- `docs/deployment.md` says the dry run exists and what it does not cover.
- `render.yaml` and `scripts/render-start.sh` do not change.

## Capabilities

### Modified Capabilities
- `delivery-pipeline`: CI proves the deploy-time migrate and seed succeed and are repeatable before merge.

## Impact

`.github/workflows/ci.yml`, `docs/deployment.md`. No app code, no AGENTS.md or ADR edit.
