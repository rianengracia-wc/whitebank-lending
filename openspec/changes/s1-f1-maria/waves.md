# Waves: s1-f1-maria

Status: approved
Slice: S1, flow F1 (`docs/PLAN.md`). Branch: `feat/s1-f1-maria`. Preset: `full`: the change touches money (the schedule), permissions (roles, maker-checker) and a state machine (application statuses), so the independent `rules-auditor` review runs in addition to `/spec-review` and `/code-review`.
Criteria: `docs/acceptance/f1-auto-approve.md` AC-F1-01 to AC-F1-32 (24 Must, 8 Should) and the 129 scenarios in `specs/`. Must criteria are built and tested first. Should criteria (AC-F1-08, 09, 17, 20, 27, 30, 31, 32) stay in their groups but are the cut order if time runs short.
Shared-file owner: main session (root `package.json`, lockfile, `turbo.json`, `tsconfig.base.json`, `eslint.config.mjs`, `.env.example`, root `README.md`, migrations, `apps/api/src/app.module.ts`, `packages/base/src/index.ts`, `docs/`). Parallel agents commit only inside their own folders, never the lockfile, and report the shared-file change they need instead of editing it. Dependencies for every group are installed in wave 1, so agents do not add root dependencies.
Agent hygiene (from the S0 retro): each agent first checks that its worktree contains the feature branch's latest commit (fast-forward if not), then reads the change's specs, design and tasks.
Test databases: parallel agents must not share one database, because the suites reset and reseed their tables. Before wave 2 the main session creates `whitebank_lending_test_a`, `_b`, `_d`, `_e` and `_t` next to `whitebank_lending_test` (used by the main session), and each agent gets its own `DATABASE_URL`. DB-backed Jest suites run in band (`--runInBand`) within a package.

| Wave | Group (tasks.md) | Mode | Owner | Folders | Covers (AC ids) | After | Priority |
|---|---|---|---|---|---|---|---|
| 1 | 1 Contracts freeze (1.1 to 1.8) | serial | main session | `packages/core`, `packages/contracts`, `packages/base` entities, migration, seeds, skeletons, test helpers, root files, `docs/` | AC-F1-24 (money helpers), database refusal of edits (AC-F1-17, AC-F1-28) | none | Must |
| 2 | 2 access-control, api-errors, case-history, S0 carry-overs (2.1 to 2.7) | parallel | agent A (worktree, db `_a`) | `packages/core` (guards, decorators, filter, logging), `packages/base/src/auth`, `packages/base/src/history`, `apps/api/src/migrate.ts`, `apps/api/README.md` | AC-F1-01, 02, 03 (guard), 28 (service), 31; api-errors; the modified platform-health and delivery-pipeline scenarios | wave 1 | Must (AC-F1-31 Should) |
| 2 | 3 external-ports and decision rules (3.1 to 3.4) | parallel | agent B (worktree, db `_b`) | `packages/base/src/simulators`, `packages/base/src/decisioning/rules` | AC-F1-11, 12, 13, 14, 23, 26 (port idempotency), external-ports | wave 1 | Must |
| 2 | 4 staff-workspace UI (4.1 to 4.6) | parallel | agent C (worktree, no db) | `apps/backoffice`, `packages/ui` | AC-F1-01 (UI), 07 (UI), 29, 30 (UI) | wave 1 | Must (AC-F1-30 Should) |
| 3 | 5 application-intake and decision service (5.1 to 5.5) | parallel | agent D (worktree, db `_d`) | `packages/base/src/applications`, `packages/base/src/decisioning/service` | AC-F1-04, 05, 06, 07, 08, 09, 10, 15, 16, 17, 24 (input); visibility; case-history endpoints | waves 1 and 2 merged | Must (AC-F1-08, 09, 17 Should) |
| 3 | 6 loan-booking (6.1 to 6.5) | parallel | agent E (worktree, db `_e`) | `packages/base/src/booking` | AC-F1-18, 19, 20, 21, 22, 24, 25, 26, 27, AC-F1-03 on the real endpoints | waves 1 and 2 merged | Must (AC-F1-20, 27 Should) |
| 3 | Independent API tests for the Must criteria | parallel | `test-engineer` (worktree, db `_t`) | test files only, under `apps/api/test/acceptance/` | AC-F1-01, 02, 03, 04, 05, 06, 07, 10, 11, 12, 13, 14, 15, 16, 18, 19, 21, 22, 23, 24, 25, 26, 28 | wave 1 (works from the acceptance file, the contracts and the OpenAPI document, never the implementation) | Must |
| 4 | 7 Integration, reviews and delivery (7.1 to 7.7) | serial | main session | merged tree, GitHub | the journey test, the criteria check, AC-F1-32 (manual), all reviews | waves 2 and 3 merged | Must; AC-F1-32 Should |

## Wave notes

**Wave 1 gate:** group 1 is committed and `pnpm install --frozen-lockfile`, lint, typecheck, test and build pass, the migration creates the schema, and the seed is idempotent, before any agent starts. The test databases exist.

**Wave 2:** three agents, the cap. Folders are disjoint and there is no `after:` link between groups 2, 3 and 4. Agent A owns the guards but not the application endpoints (they arrive in waves 3), so its guard tests use a test-only controller kept in test files. Agent B is pure functions and adapters with no HTTP routes. Agent C builds the screens against typed fixtures and integrates in wave 4. After merging: regenerate the lockfile, then lint, typecheck, test and build.

**Wave 3:** three agents again: D and E need groups 2 and 3 merged (D needs history, the guards and the decision rules; E needs the history, guards, ports and schedule). E's tests start from the wave-1 helper that creates an application in a given status, so it does not wait for D. The `test-engineer` writes AC-named tests for the Must criteria from the acceptance file and the frozen contracts only; those tests run against the merged result in wave 4, and any failure is a finding, not something the test-engineer fixes.

**Wave 4:** wire the modules and regenerate the lockfile; write and run the F1 journey test; run the criteria check (every Must AC has a passing AC-named test), including the independent tests; run the UI against the real API and check 375 px and 1280 px with the Playwright MCP (manual, AC-F1-32, a recorded known gap); fresh clone from a short path; independent reviews in fresh agents (`/spec-review`, `rules-auditor`, `/code-review`, up to three fix rounds); drift check, retro and the PR draft. Pushing the branch and opening the pull request need your approval at that point.

**Cut order if time runs short** (from the PLAN, applied to S1): drop the AC-F1-32 manual width check first, then AC-F1-31, 30, 27, 20, 17, 09 and 08 (their neighbouring Must behavior stays). Never cut: roles and maker-checker, the decision record and its reproducibility, the exact schedule, idempotent booking, case history, the independent tests, the design notes and the AI evidence.

**Risks to watch:** group 1 is the critical path and decides how fast everything else goes; three agents sharing one database would corrupt each other's tests (hence one database each); a wave-2 agent that starts from the wrong base (fix: the base check above); concurrent-booking tests must assert on final row counts, not timing.

## Recorded results

- Wave 1 (contracts freeze, main session): tasks 1.1 to 1.8 done. Gate with the cache bypassed and the real test database: lint 10/10, typecheck 10/10, build 6/6, test 10/10 (core 17, base 8, api 13).
  - Shared types, DTO classes and money helpers in `packages/core` (a decorator-free `@whitebank/core/shared` entry point for the UI; `Money` is a decimal.js clone with half-up rounding). `loadConfig` now also requires `JWT_SECRET`; migrations and the seed use `loadDatabaseConfig` (database setting only).
  - Four ports in `packages/contracts` (the write ports take an opaque `context` so the simulated core can write inside the booking transaction).
  - 14 entities and the first migration in `packages/base` (file `1764000000000_initial_schema.ts`, snake_case by the product owner's convention, recorded in the `nestjs-conventions` skill). `case_history` and `decision_records` are append-only through triggers (verified: UPDATE and DELETE are refused). The data source migration glob now ignores `.d.ts` files.
  - Idempotent seed (tenant, product, rule set v1, four staff users with a documented synthetic demo password, Maria in the simulated core); run twice it leaves one of each (verified). `pnpm --filter @whitebank/api seed`.
  - Frozen contracts for the parallel groups: `packages/base/src/history/history.types.ts` (history service) and `packages/base/src/decisioning/rules/decide.contract.ts` (`decide`). Skeleton modules are imported in `apps/api/src/app.module.ts`; `AppModule.register` now takes `{ databaseUrl, jwtSecret }`.
  - Test helpers exported as `testing` from `@whitebank/base`: `itWithDb` (skips locally, fails in CI), `resetAndSeed`, `createApplicationInStatus`.
  - OpenAPI document generated from the controllers in a test helper (not served; full route list asserted in 7.1).
  - Changes to S0 tests the freeze required: the migration D8 test now runs the script twice and expects "No migrations to apply" the second time; tests use `testAppOptions`; a new H11 test names `JWT_SECRET`. `base` and `api` tests run in band. `autoLoadEntities` kept so later modules can register entities.
  - Per-agent test databases created: `whitebank_lending_test_a`, `_b`, `_d`, `_e`, `_t`.
