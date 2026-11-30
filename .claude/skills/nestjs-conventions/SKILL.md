---
name: nestjs-conventions
description: Conventions for the NestJS API and feature modules in this repo. Use when writing or changing code in apps/api, packages/base, packages/core or packages/contracts.
---
# NestJS conventions

- **Placement:** feature modules and migrations in `packages/base`; DTOs, guards, decorators in `packages/core`; port interfaces in `packages/contracts`; module wiring and bootstrap in `apps/api`. One folder per PRD module (PLT, INT, IH, DEC, WF, BKG).
- **Ports:** external systems (bureau, KYC/AML, core, disbursement) are reached only through a port in `packages/contracts`. The simulated adapter is labelled, deterministic, and has failure switches (ADR-002).
- **Validation:** class-validator DTOs on every input. Errors are RFC 9457 `application/problem+json` with a readable `detail`.
- **Auth:** JWT guard then role guard on every route (ADR-003). Business rules (authority limit, state check, maker is not checker, override reason) live in the service, inside the transaction. Never rely on the UI.
- **Money:** `decimal.js` in code, `NUMERIC(18,2)` in the database, decimal strings in JSON. No `number`, `parseFloat` or `toFixed` on amounts (ADR-001).
- **Booking:** idempotency key, unique constraints, row lock in one transaction (ADR-004).
- **History and decisions:** append-only; no update or delete route or repository method (ADR-005).
- **Persistence:** TypeORM on PostgreSQL; database names are snake_case: plural table names, snake_case columns (`tenant_id`, `created_at`), and migration files named `<timestamp>_<snake_case_name>.ts` (the class inside is `<PascalName><timestamp>`, which TypeORM requires); every table carries `tenant_id` (A14). Migrations are owned by the main session, not by parallel agents.
- **Logging:** never log secrets, tokens or personal data.
- **Tests:** Jest. Name each test with its AC id from `docs/acceptance/`. Success, invalid and unauthorized for every criterion. A test that needs an environment variable (for example `DATABASE_URL`) must have it listed under turbo's `env` for the `test` task (not `passThroughEnv`, which stays out of the cache hash and lets a skipped run be replayed as a pass), and must fail, not skip, when `CI` is `true` and the variable is missing. Database test suites reset and reseed a shared database, so test tasks must not run in parallel across packages: run them with `turbo ... test --concurrency=1` (the root `pnpm test` already does); parallel agents each use their own database.
- **Timeouts in tests:** the per-call timeout of a port (`PORT_TIMEOUT_MS`) must be longer than a healthy call in the same test setup. A timeout does not cancel work already running, so a too-short test value abandons a working call mid-write and the retry then reads a half-written result; only a switched failure mode should time out.
- **Test data:** tests create rule sets through one test-support helper, never by inserting into `ruleset_versions` directly: the version in force is chosen by its status and effective time (s9a), so a hand-written row is silently ignored. A fixture helper such as `createApplicationInStatus` accepts only the statuses it can build; add a status to its type together with the data for it.
- **Canary tests:** a test that guards a shared list (migrations, roles and actions, simulator switches, the route list) must not freeze a length or an exact set that other slices extend. Count migrations with `ds.migrations.length` and assert that your own entries are present. The one exact-list canary (the route list) is updated in the task that adds the route.
- **Shared wiring files:** edit module lists and config with exact, reviewed edits, never a pattern-based bulk replacement; check the result for duplicates.
- **Swagger:** decorate controllers so the OpenAPI document is the contract the UI builds against.
