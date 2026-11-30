# Tasks

Conventions. Scenario names in `specs/` carry the AC id they serve; a test task covers every scenario of the listed AC ids, with the test named by that id, written before the code it tests (it fails first). Acceptance file: `docs/acceptance/s9c-holiday-calendars.md`. Database for tests: your own, `whitebank_test_s9c`. Narrow gate only. Every test sets its own clock or instants; none reads the real date.

Shared files, owned by the main session only: root config, `pnpm-lock.yaml`, `apps/api/src/app.module.ts`, `packages/base/src/entities.ts`, `packages/base/src/seed.ts`, `docs/STATUS.md`. The migration is owned by the main session (range 1764011000000-1764011999999). Do not edit AGENTS.md, `docs/adr`, `openspec/config.yaml`, agent files or skills.

Parallel plan (for `/plan-change`): group 1 serial (main) -> group 2 in parallel: 2 calendar API (A) and 3 turnaround report (B), both after 1 -> 4 backoffice (C, after 1 and 2.3 fix the DTO and the route) -> 5 docs and checks (main).

## 1. Contracts freeze and the shared rule

Owner: main session, serial. Folders: `packages/core`, `apps/api` (route lists), `apps/backoffice` (shared lib files).

- [x] 1.1 `packages/core/src/shared/holidays.ts`: `HolidayKind`, `HolidayCalendarDto` (`version`, `timeZone`, `simulated: true`, `holidays: { date, name, kind }[]`), `BUSINESS_DAY_SECONDS = 86400` and the pure `isBusinessDay`, `businessSeconds`, `addBusinessSeconds`, `nonBusinessDays` (D4); export from the package index; a `shortcut:` comment for the fixed-offset day (D4).
- [x] 1.2 Write the failing unit tests first, `packages/core/src/shared/holidays.spec.ts`, for AC-HOL-05 to 09: Sat, Sun, Bonifacio Day and a Tuesday; the Sunday holiday 2026-11-01 counted once; Fri 17:00 to Tue 09:00 = 16 h with the Monday holiday and 40 h with an ordinary Monday (week of 2026-11-20); 2026-11-27T17:00:00Z is Saturday in Manila; the due instant Tuesday 2026-12-01 10:00 and the round-trip (business time start to due equals the target) over a table of starts and targets; end before start, equal instants, Sunday start, 2028 weekends only; 2027-12-25 (a Saturday holiday) once.
- [x] 1.3 `packages/core/src/shared/dto.ts`: `TurnaroundReportDto` gains `businessDaysOnly: true` and `calendarVersion: number`.
- [x] 1.4 `apps/api/src/openapi.spec.ts`: add `GET /holiday-calendar` to the route lists.
- [x] 1.5 `apps/backoffice/lib/resources.ts`, `lib/queries.ts`: `holidayCalendar()` and `useHolidayCalendar()` (long `staleTime`, no alert on error); BFF allow-list regex gains `holiday-calendar` and a case in `server.test.ts` (`app/api/bff/[...path]/route.ts`).
- [x] 1.6 grep for any other test that enumerates the BFF allow-list or the route list and update only what enumerates them.

## 2. Calendar data and route (AC-HOL-01 to 04)

Folder: `packages/base/src/holidays`, `packages/base/src/migrations`, seeder, `apps/api` acceptance tests. Depends on 1.1.

- [x] 2.1 Write the failing tests first, `apps/api/src/acceptance/s9c/holiday-calendar.acceptance.spec.ts`: AC-HOL-01 (simulated, `Asia/Manila`, sorted, the three named dates and their kinds, 2026 and 2027 present), AC-HOL-02 (a version 2 and another tenant's row inserted by SQL; only the tenant's version 2 comes back), AC-HOL-03 (UPDATE and DELETE rejected, row unchanged), AC-HOL-04 (every role 200, no token 401, POST, PUT, PATCH and DELETE refused, row count unchanged).
- [x] 2.2 Migration `1764011000000_holiday_calendar.ts` (class `HolidayCalendar1764011000000`): `holiday_calendars` and `holidays` as in D2 with the `forbid_change()` trigger on `holidays`; `down` drops both. A canary-safe migration count (`ds.migrations.length`).
- [x] 2.3 Entities in `entities.ts`; `holidays.service.ts` (highest active version, `holiday_date::text`, time zone from the tenant settings service), `holidays.controller.ts` (`@Roles(...ROLES) @Get()`, Swagger), `holidays.module.ts`, wiring in `app.module.ts` (an exact, reviewed edit, no duplicate).
- [x] 2.4 `seed-data.ts` and `seed.ts`: the named seeder `holiday-calendar` inserting version 1 for 2026 and 2027, `ON CONFLICT DO NOTHING`. Before writing the dates, check them against the official proclamation lists and note in the file that the list is SIMULATED and omits Islamic and local holidays (design, Risks). Add the seeder to the seeder-list tests only by presence, never by count.

## 3. Turnaround report in business time (AC-HOL-14, 15, 18)

Folder: `packages/base/src/reports`, `apps/api` acceptance tests. Depends on 1.1 and 1.3; 2.3 for the calendar service.

- [x] 3.1 Re-pin the one s10a test that reads the real clock first (AC-HOL-18): `reports.acceptance.spec.ts` AC-RPT-05 seeds on 2026-11-17 and 2026-11-18 and overrides `CLOCK`; expectations unchanged; run it against the current code to see it still pass before the change. AC-RPT-04 (fixed `T0`) is not edited.
- [x] 3.2 Write the failing tests, `apps/api/src/acceptance/s9c/turnaround-business-time.acceptance.spec.ts`: AC-HOL-14 (Fri 2026-11-20 17:00 to Mon 2026-11-23 09:00 gives 57 600 s overall and under the user; Recommended to Approved over the weekend in business time; `businessDaysOnly` true and `calendarVersion` 1), AC-HOL-15 (23 business hours across a weekend is within; 24 business hours + 1 s is not; open since Friday 17:00 read at Monday 09:00 is not past target; one open past target on a weekday), the holiday case (Fri 2026-11-27 to Tue 2026-12-01 over Bonifacio Day), and the existing 403 and 401 access rows still hold.
- [x] 3.3 `reports.service.ts`: inject `CLOCK` and the holidays service; `turnaround()` selects the pairs per stage with the same CTEs, range and tenant filters, then computes business seconds, median (mean of the two middle values, rounded), maximum, per user and overall, and the SLA counts in TypeScript (D6); keep `SLA_TARGET_SECONDS` as `BUSINESS_DAY_SECONDS`; response gains `businessDaysOnly` and `calendarVersion`; a `shortcut:` comment. Unit test the median helper (odd, even, empty).
- [x] 3.4 `reports.module.ts`: provide `CLOCK` with `systemClock` and import the holidays module.

## 4. Backoffice: timer, queue, reports (AC-HOL-10 to 13, 16)

Folder: `apps/backoffice` (load the `web-conventions` skill first). Depends on 1.1, 1.3 and 1.5.

- [x] 4.1 Write the failing pure tests first, `lib/referrals/referral-model.test.ts`: `slaInfo` with a calendar for AC-HOL-10 (Fri 2026-11-27 17:00 referred, read Tue 2026-12-01 09:00: 16 h, the due text, "Not counted: Sat 28 Nov, Sun 29 Nov, Mon 30 Nov (Bonifacio Day)", "Simulated calendar", not "4 days ago"), AC-HOL-11 (`past` and the wording past the due time), and without a calendar (the old output, AC-HOL-13). Keep the existing cases untouched.
- [x] 4.2 `lib/referrals/referral-model.ts`: `slaInfo(referredAtIso, now, calendar?)` and the business elapsed wording (D7), using the core functions; no `Date` arithmetic on days in the component.
- [x] 4.3 Component tests (use `renderAs` and `mockApi`): the case panel and the queue for AC-HOL-10, 12 (the same elapsed text on both) and 11 (past due: words, no alert, no blocked action), and AC-HOL-13 (the calendar route failing: the clock elapsed text, no alert). Edit `referral-review.tsx` and `referral-queue.tsx` to take the calendar from `useHolidayCalendar()` and render the new strings; layout rules and `docs/ui-checks/layout-check.md` for the two screens at 375, 768, 1280, 1920 and 2560 px.
- [x] 4.4 `lib/reports/reports-model.ts`: the business-time line (D9) and `targetText` reading 86 400 s on the referral SLA as "1 business day"; unit test; `components/reports/reports-screen.tsx` renders it; a screen test for AC-HOL-16 (business time, weekends and holidays not counted, calendar version, "Simulated calendar"). The existing reports screen tests are edited only for the new line.

## 5. Docs and checks

Owner: main session. In the same PR.

- [x] 5.1 `docs/assumptions.md`: A-S9c-1 to A-S9c-6 and a pointer from A35 and from A49; the AC-RPT-05 line in `docs/acceptance/s10a-reports.md` (24 hours of business time); `docs/STATUS.md`; `docs/ROADMAP.md` (LND-PLT-005 Partial: In, editor deferred, the editor named in deferrals as a clause of the requirement; the A-S9c-4 deviation visible for the reviewer); `docs/deferrals.md` (the editor under maker-checker, Islamic and local holidays, business hours, per-team calendars, breach alerts and other SLA targets, installment due dates and offer validity stay as they are); `docs/architecture.md` (the route and the shared functions); `docs/ai-evidence.md`; `docs/acceptance/s9c-holiday-calendars.md` already written. Do not touch AGENTS.md, `docs/adr`, `openspec/config.yaml`.
- [ ] 5.2 Non-regression (AC-HOL-17): run the F1, F2, F6 (S3), S2b, s8, s10 acceptance suites and the personas unedited; `git diff` shows no edit to them. The only existing acceptance test edited is the s10a pair (3.1).
- [ ] 5.3 Narrow gate: `turbo` build, lint, typecheck and test with `--concurrency=1` on `whitebank_test_s9c`; the real-API walkthrough of the timer and the turnaround (as the supervisor and the loan officer); rebase on `develop` before the PR; do not push or merge.
