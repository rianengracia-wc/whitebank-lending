## Context

No throttling existed; `docs/architecture.md` listed "No rate limiting anywhere". The console reaches the API through the Next.js BFF (`apps/backoffice/app/api/bff`) and `/api/session`, which do not forward the browser's address, so the API sees the BFF host for every console user. Verified in code: a search of `apps/backoffice/app` and `lib` finds no `x-forwarded-for` handling.

## Goals / Non-Goals

**Goals:** limit abuse of every route; make password guessing slow; never let one person's failures lock out others; keep existing test suites unaffected.

**Non-Goals:** a shared store across API instances, per-user limits on routes other than sign-in, a lockout or CAPTCHA, forwarding the real client IP from the BFF (a forwarded header could be forged by a direct caller), MFA.

## Decisions

- **`@nestjs/throttler` v6 with a global `APP_GUARD`** in `AppModule` (module wiring stays in `apps/api`). Chosen over a hand-written counter because it is the standard Nest mechanism and covers every route with no per-controller code.
- **`AppThrottlerGuard`** (`apps/api/src/security/throttler.guard.ts`) subclasses `ThrottlerGuard`: the tracker is the IP, and for `POST /auth/login` it is IP plus username (first 64 characters). Behind the BFF all users share one IP, so an IP-only sign-in limit would block everyone after a few attempts.
- **Sign-in limit 10 per 60 s** via `@Throttle` on `AuthController.login`; chosen with the user over 5 to leave room for typos.
- **Global default 600 per 60 s per IP**, generous because console users share the BFF IP. Tunable with `THROTTLE_LIMIT` and `THROTTLE_TTL_MS` (core config).
- **Off when `throttleLimit` is not passed** to `AppModule.register`, so the acceptance suites (one IP, thousands of requests) are unaffected; `main.ts` always passes it.
- **429 body**: the guard overrides `throwThrottlingException` to throw an `HttpException` 429 with a plain message, so the existing problem-JSON filter renders it.
- **`trust proxy` 1** in `main.ts` so the client IP is read from the proxy header on Render.
- **Logo link**: `AppShell` takes `homeHref` and wraps the wordmark (sidebar and phone header) in the host's link component; `StaffShell` passes `homeFor(role)`. Plain text when omitted, so other hosts are unchanged.

Assumption A-SRL-1: counts live in memory in each API process (single instance, as the rest of the MVP assumes); they reset on restart and are not shared across instances. A-SRL-2: 600 per minute per IP is enough for a console behind one shared address; revisit with real traffic.

## Risks / Trade-offs

- Anyone can lock a known username for a minute with bad passwords (per-username count).
- One IP can try 10 passwords a minute for each username it chooses.
- Behind the BFF every console user shares the global 600 per minute; a busy tenant could hit it. The limit is configurable.
- In-memory counters do not survive restarts or scale-out.
