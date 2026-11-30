## 1. Contract and configuration

- [x] 1.1 Add `THROTTLE_LIMIT` and `THROTTLE_TTL_MS` to `packages/core` config and types, defaults 600 and 60000 (AC-RL-05)
- [x] 1.2 Add `throttleLimit` and `throttleTtlMs` to `AppModuleOptions`; `main.ts` passes them and sets `trust proxy` 1

## 2. Implementation

- [x] 2.1 Add `@nestjs/throttler` ^6 to `apps/api` and `packages/base`
- [x] 2.2 `ThrottlerModule.forRoot` and global `AppThrottlerGuard` in `AppModule`, off when `throttleLimit` is omitted (AC-RL-01, AC-RL-02)
- [x] 2.3 `AppThrottlerGuard`: IP tracker, IP plus username for `POST /auth/login`, plain 429 message (AC-RL-01, AC-RL-04)
- [x] 2.4 `@Throttle` 10 per 60 s on `AuthController.login`; export `AuthController` and `AuthService` (AC-RL-03)
- [x] 2.5 `AppShell` `homeHref`; `StaffShell` passes `homeFor(role)` (AC-RL-06, AC-RL-07)

## 3. Tests

- [x] 3.1 `apps/api/src/security/throttle.spec.ts`: eleventh sign-in 429 with the plain message, another username still 200 (AC-RL-01, AC-RL-03, AC-RL-04)
- [x] 3.2 `packages/core/src/config.spec.ts`: defaults (AC-RL-05)
- [x] 3.3 `packages/ui/src/app-shell.test.tsx`: logo links home, plain text without a home (AC-RL-06, AC-RL-07); the test was committed before the code
- [x] 3.4 Name the tests above with their AC ids; add AC-RL-02 (window reset, a 400 ms window) and the AC-RL-05 invalid-value cases

## 4. Docs

- [x] 4.1 `docs/architecture.md` limitation line and `docs/deployment.md` environment table
- [x] 4.2 `docs/acceptance/api-rate-limiting.md`
