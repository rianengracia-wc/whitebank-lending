# Tasks

Conventions. Scenario names in `specs/` carry the AC id they serve; a test task covers every scenario of the listed AC ids, with the test named by that id, written before the code it tests (it fails first). Acceptance file: `docs/acceptance/s10c-portfolio-reports.md`. Database for tests: your own, `whitebank_test_s10c`. Narrow gate only.

Shared files, owned by the main session only: root config, `pnpm-lock.yaml`, `apps/api/src/app.module.ts` (not touched), `docs/STATUS.md`. No migration, no seed, no new role or action. Do not edit AGENTS.md, `docs/adr`, `openspec/config.yaml`, agent files or skills.

Parallel plan (for `/plan-change`): group 1 serial (main) -> group 2 in parallel: 2 reports API (A), 3 backoffice (B, after 1.1 fixes the DTO) -> 4 docs and checks (main).

## 1. Contracts freeze

Owner: main session, serial. Folders: `packages/core`, `apps/backoffice` (shared lib files), `apps/api` (route lists).

- [x] 1.1 `packages/core/src/shared`: `COLLECTIONS_REPORT_MIN_CASES = 10` and `CollectionsPerformanceDto` (`simulated: true`, `from`, `to`, `lowVolume`, `rows` by bucket and `totals`, each with `cases`, `cured`, `contacts`, `reached`, `promises`, `kept`, `broken`, `open`, `overdue`, `recovered`, `contactRate`, `promiseKeptRate`, `cureRate`, `recoveryRate`; rates `string | null`, money strings).
- [x] 1.2 `apps/api/src/openapi.spec.ts`: add `GET /reports/collections-performance` to the two route lists.
- [x] 1.3 `apps/backoffice/lib/resources.ts`, `lib/queries.ts`: `collectionsPerformanceReport(range)` and its query key; BFF allow-list regex gains `collections-performance` (`app/api/bff/[...path]/route.ts`).
- [x] 1.4 grep for any test that reads the BFF allow-list or lists the report routes besides `openapi.spec.ts`, and update only what enumerates them.

## 2. Collections performance API (AC-RPT5-01 to 11)

Folder: `packages/base/src/reports` and `apps/api` acceptance tests. Depends on 1.1.

- [x] 2.1 Write the failing tests first: API acceptance `apps/api/src/acceptance/s10c/collections-performance.acceptance.spec.ts` for AC-RPT5-01 to 09 (seed cases, contacts and promises by SQL, boundaries at 9 and 10 cases, 2026-11-15 range, exact money 11650.50, no personal data in the body), AC-RPT5-10 (every other role 403, collections included, no token 401), AC-RPT5-11 (POST, PUT, PATCH, DELETE refused, row counts unchanged), AC-RPT5-06 invalid ranges (400).
- [x] 2.2 `reports.service.ts`: extract `parseRange(r)` from `range()` (D6); `range()` keeps its behaviour.
- [x] 2.3 `collectionsPerformance(range)`: the two grouped queries over the cohort (D2), decimal.js ratios and sums, `null` for a zero denominator, totals from the rows, `lowVolume`, `simulated: true`, bucket order by the configured bounds; `shortcut:` comment (D2).
- [x] 2.4 `reports.controller.ts`: `@Roles('loan_ops_supervisor') @Get('collections-performance')`; no write handler.
- [x] 2.5 Unit test of the ratio and total helpers if they are exported (zero denominator, 4 digits, exact sums).

## 3. Reports screen (AC-RPT5-12)

Folder: `apps/backoffice` (load the `web-conventions` skill first). Depends on 1.1 and 1.3.

- [x] 3.0 Write `screens.md` for the new section before 3.1 (one section after the decision mix: figures with counts, recovery, bucket table, three states, low-volume note, Simulated label).
- [x] 3.1 Failing tests first: `lib/reports-model.test.ts` for the new pure functions (rate text, null rate "No data yet", figure text "3 of 4", empty and low-volume detection, bucket rows) and `reports-screens.test.tsx` for the section with data, empty, error with the other three still shown, and the low-volume note (AC-RPT5-12, AC-RPT-11).
- [x] 3.2 `lib/reports-model.ts`: the pure functions and the section note.
- [x] 3.3 `components/reports-screen.tsx`: the fourth `ReportSection`, responsive table (phone and desktop), "Simulated" label, no fetch in the component.
- [x] 3.4 Layout check at 375, 768, 1280, 1920 and 2560 px against the real API (docs/ui-checks/layout-check.md), under the heavy lock, run by hand.

## 4. Docs and checks

Owner: main session, after 2 and 3.

- [x] 4.1 `docs/assumptions.md`: A-S10c-1 to A-S10c-4 from design.md. `docs/STATUS.md`: S10c rows. `docs/ROADMAP.md`: LND-RPT-005 Partial (what is cut), LND-RPT-004 Deferred with the reason. `docs/deferrals.md`: LND-RPT-004 whole, and the S10c pointer in the S8a row updated. `docs/architecture.md`: the route. `docs/ai-evidence.md`: lines for the slice. `docs/PLAN.md`: the S10c row says LND-RPT-005 only, LND-RPT-004 deferred. `openspec/specs/ops-reports/spec.md` Purpose is updated by the archive step, not by hand.
- [x] 4.2 Narrow gate: eslint on changed files, typecheck of `packages/core`, `packages/base`, `apps/api` and `apps/backoffice`, only the changed and related tests, one command at a time; canary specs for routes and the BFF allow-list (both change). Confirm AC-RPT5-13: the s10a, s8a, F1, F2, F6 and S3b acceptance suites pass unedited.
- [x] 4.3 `/spec-review`, a manual run of the report as the supervisor over a feed load and a contact, `/code-review`.
- [x] 4.4 Merge develop into the branch before the PR. Do not push or merge; agents never approve.
