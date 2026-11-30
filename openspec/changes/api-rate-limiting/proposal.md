## Why

The API has no rate limiting: a caller can send unlimited requests, and a password can be guessed with no limit (docs/architecture.md listed it as a known limitation). The staff console's logo and product name are plain text, so a user deep in the console has no one-click way back to their home screen. No PRD requirement ID covers either; both are hardening and usability fixes found during the final review (non-functional-requirements and backoffice-shell specs; nothing in the PRD is contradicted).

This change is written after the work was built on branch `chore/fixes-and-docs` (PR #43), so its tasks are recorded as done and the requirements describe what was built.

## What Changes

- Every API route is limited per client IP (default 600 requests per 60 s). Over the limit the API answers 429 as `application/problem+json` with a readable `detail`.
- `POST /auth/login` has a tighter limit: 10 attempts per 60 s for each IP and username pair, so one account cannot be guessed quickly and one user's failures never block other users behind the same address.
- The limits are configurable (`THROTTLE_LIMIT`, `THROTTLE_TTL_MS`); the API trusts one proxy hop so the client IP is the caller, not the host proxy.
- The staff shell logo and product name link to the signed-in role's home screen.

## Capabilities

### New Capabilities
- `api-rate-limiting`: per-IP request limit on every route, a tighter sign-in limit per IP and username, 429 as problem JSON.

### Modified Capabilities
- `backoffice-shell`: the shell logo and product name lead to the role's home screen.

## Impact

- `apps/api` (module wiring, `AppThrottlerGuard`, bootstrap), `packages/base/src/auth` (sign-in limit, exports), `packages/core` (config).
- `packages/ui` `AppShell` (`homeHref`), `apps/backoffice` `StaffShell`.
- New dependency `@nestjs/throttler` ^6 in `apps/api` and `packages/base`.
- Docs: `docs/architecture.md` limitation line, `docs/deployment.md` environment table, `docs/acceptance/api-rate-limiting.md`.
