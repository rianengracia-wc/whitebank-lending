## Context

Observed in the code, not assumed:

- `packages/base/src/reports/reports.service.ts` (s10a): `SLA_TARGET_SECONDS = 86400` ("one business day as 24 hours (A35)"); `turnaround()` builds start/end CTEs over `case_history` and computes the figures in SQL with `extract(epoch FROM en.ts - st.ts)`, `percentile_cont(0.5)`, `max` and `GROUPING SETS ((), (actor_name))`; the open-past-target count uses `now()` in SQL. The service has no clock. `TurnaroundReportDto` is in `packages/core/src/shared/dto.ts` (`sla?: { targetSeconds, withinTarget, ended, openPastTarget }`).
- `apps/backoffice/lib/referrals/referral-model.ts`: `elapsedText` and `slaInfo(referredAtIso, now)` (pure, `now` a parameter; "Target: 1 business day", `past` when over 24 clock hours). Used by `components/case/referral-review.tsx` (the case timer, inside `Evidence`) and `components/referrals/referral-queue.tsx`. `lib/reports/reports-model.ts` has `slaSentence` and `targetText`.
- `tenant_settings` (LND-PLT-003) already holds the tenant `time_zone`; `TenantSettingsController` is the pattern for a read-only route open to every signed-in role. Seeders are named objects in `packages/base/src/seed.ts` with data in `seed-data.ts` (for example `document-reference-data`), after the schema by migration. `forbid_change()` is the append-only trigger function from the initial schema.
- `docs/assumptions.md` A35: the referral SLA is one business day, shown as information, "weekends and holidays are not modelled; LND-PLT-005 is deferred". This change retires that sentence. `docs/acceptance/s10a-reports.md` AC-RPT-05 and the staff-workspace scenario AC-F2-22 are the two places the SLA is specified.
- `apps/api/src/acceptance/s10a/reports.acceptance.spec.ts` (read): AC-RPT-05 seeds referrals with real `Date.now()` offsets (`new Date(now - 25 * 3600_000)`) and AC-RPT-04 seeds trails in seconds; with a business-time rule both would change with the weekday the suite runs on (D6).
- Not read, to check when implementing (marked unverified): the F2 UI tests that render the referral panel and queue (`components/case/referral-screens.test.tsx`) and what `mockApi` answers for an unmocked route; the `entities.ts` registry shape; the F1/F2/F6 suites' use of `/reports`. The plan assumes an unmocked route fails quietly and the existing tests never read `/reports`.

Specs relied on: `ops-reports`, `staff-workspace`, `access-control`, `tenant-theming` (time zone), `case-history` (not changed), `delivery-pipeline` (seeders). The archived `2026-11-29-s10a-reports` and `2026-11-30-s10c-portfolio-reports` were read first; their designs are the pattern.

## Goals / Non-Goals

**Goals:** a per-tenant, seeded, versioned holiday calendar; one shared implementation of business time and the due instant; the case timer, the referral queue and the turnaround report all use it and say so; F1, F2 and F6 unchanged.

**Non-Goals:** the calendar editor and its maker-checker, business hours inside a day, breach alerts, other SLA targets, moving offer validity or installment dates (D1, D8).

## Decisions

### D1. What "LND-PLT-005 whole" means in the MVP
The PRD sentence is "Holiday calendars and business-day rules per tenant for SLAs and due dates". The slice builds the calendar, the rules and every place the lending code owns a due time (the SLA timer and the report). The other two "due dates" are not the lending code's to move: installment due dates come from the core (ADR-001, "schedules come from the core"), and the offer validity is a versioned rule-set value in calendar days that S2b's tests and F1/F2 outcomes rely on (the slice must not change F1, F2 or F6). Changing them is outside this requirement as the MVP can honour it, and is written down as A-S9c-5, not silently left. The one clause that is left out is the editor under maker-checker (the non-negotiable: config changes are versioned and maker-checker approved); it needs the S9 configuration editor, so it is dropped whole, named in `docs/deferrals.md`, in the same way as the consent text editor (S10b) and the checklist configuration (S5a). The calendar is read-only seeded data until then, so no un-approved configuration change can happen.

### D2. Two tables, append-only holidays, the version in force by the highest active version
`holiday_calendars (tenant_id, version, active, created_at, PK (tenant_id, version))` and `holidays (tenant_id, calendar_version, holiday_date date, name, kind, PK (tenant_id, calendar_version, holiday_date))` with a foreign key to the calendar and the `forbid_change()` trigger on `holidays`. `kind` is checked to `regular` or `special_non_working`. A new calendar is a new version row by migration, never an edit (as the rule sets). Migration `1764011000000_holiday_calendar.ts` (inside this slice's range, class `HolidayCalendar1764011000000`); the data goes in by a named seeder `holiday-calendar` (data in `seed-data.ts`), like `document-reference-data`, so a database that already ran the other seeders gets it. The date column is read as text (`holiday_date::text`) so the driver never turns it into a local `Date`.

### D3. The route
`GET /holiday-calendar` in a `HolidaysModule` (`packages/base/src/holidays`), `@Roles(...ROLES)` like `GET /tenant-config` (the case timer is shown to every staff role; ADR-003 R1 keeps every route closed without a token), no write handler. Body: `{ version, timeZone, simulated: true, holidays: { date, name, kind }[] }`; `timeZone` is read from the tenant settings service so there is one source of the zone. Swagger decorated. The query filters by `tenant_id` and takes the highest active version.

### D4. One pure implementation in `packages/core/src/holidays.ts`
`isBusinessDay(date, calendar)`, `businessSeconds(from, to, calendar)`, `addBusinessSeconds(start, seconds, calendar)` and `nonBusinessDays(from, to, calendar)` (the days skipped, with the holiday name when there is one). Local dates come from `Intl.DateTimeFormat` in the calendar's `timeZone`; `businessSeconds` walks the local days from the start's to the end's and adds the overlap of each business day with the interval; `addBusinessSeconds` walks forward the same way and stops with a guard after 3 660 days. An end at or before the start gives 0; a start on a non-business day simply has no overlap with it; years the calendar does not list have weekends only. Integer seconds, no float on money (none here). It is exported from `@whitebank/core` and used by `reports.service.ts` and the backoffice; the backoffice already imports `packages/*` from `dist`.
`shortcut:` a day is 24 h from its local midnight, found from the zone's offset at that instant; correct for `Asia/Manila` (UTC+8, no DST); a zone with a clock change inside a day would be an hour off that day. Upgrade when a second tenant zone with DST exists.
Why not a SQL function: the UI needs the same rule, so a second implementation would be needed anyway, and two of them drift. Why not the server computing the timer into `ReferralDto`: it would add fields to the F2 application and queue payloads that the F2 suites compare.

### D5. One business day is 24 hours of business time
The target stays 86 400 s, so AC-RPT-05's boundary (24 h within, 24 h + 1 s not) is the same on business days and A35's number does not change; only the days that do not count are skipped. A business day has no opening hours (A-S9c-1).

### D6. The turnaround report moves its arithmetic from SQL to TypeScript, and gets a clock
The three SQL aggregates cannot call a TypeScript rule. Per stage, the service selects the pairs `(application_id, actor_name, start_ts, end_ts or null)` with the same CTEs and the same range and tenant filters, then computes in TypeScript: business seconds per ended pair, median (the mean of the two middle values for an even count, rounded, as `percentile_cont(0.5)` does) and maximum, overall and per actor, and the SLA counts (`ended`, `withinTarget` at `<= 86400`, `openPastTarget` for pairs with no end, measured with `businessSeconds(start, clock.now())`). The response keeps its shape and adds `businessDaysOnly: true` and `calendarVersion`. `ReportsService` takes the existing `CLOCK` (`closure/clock.ts`) so the open count is testable; `ReportsModule` provides `systemClock`. `shortcut:` the pairs are read into memory per request (on-request aggregates, as the other reports); add a limit or a read model when volume needs it. `GROUPING SETS` and `percentile_cont` leave this method.

### D7. The timer and the queue: one function, the calendar as an optional input
`slaInfo(referredAtIso, now, calendar?)` in `referral-model.ts`: with a calendar it returns the elapsed business time in words ("16 h", "1 business day 3 h", "under 1 h"), `past` when business time exceeds 86 400 s, the due text from `addBusinessSeconds` ("Due Tue 1 Dec, 10:00"), the "Not counted: ..." line from `nonBusinessDays` and the "Simulated calendar" label; without one it returns exactly what it returns today (AC-HOL-13), so the existing F2 UI tests need no edit. A hook `useHolidayCalendar()` in `lib/queries.ts` over `resources.holidayCalendar()` (long `staleTime`, one retry at most, an error is ignored by the callers: no alert, no hand-rolled loading state); the case panel and the queue pass `data ?? null`. Components only render the strings. The BFF allow-list regex gains `holiday-calendar` with a case in `server.test.ts` in the same task (AGENTS.md, proxy routes). The route is not added to the shared `mockApi` default: it must not change the text the existing tests assert.

### D8. No history entry, no new role, no migration of existing data
Nothing changes state: the calendar is read-only and the timers are computed on read, so there is no case-history entry to write (the requirement "history entries" does not apply and is said so in the proposal). No role or action is added; reading is open to every signed-in role like `/tenant-config`.

### D9. The Reports screen says what the numbers are
The turnaround section gains one line from a pure function in `reports-model.ts`: "Business time: weekends and holidays are not counted (calendar v1). Simulated calendar." `targetText` reads 86 400 s as "1 business day" for the referral SLA. No new section, no new request: the turnaround body carries `calendarVersion`.

## Risks / Trade-offs

- **The seed list can be wrong.** The 2026 and 2027 dates are from my knowledge of the Philippine national holidays and proclamations (regular: 1 Jan, Maundy Thursday, Good Friday, 9 Apr, 1 May, 12 Jun, last Monday of August, 30 Nov, 25 Dec, 30 Dec; special non-working: Chinese New Year, Black Saturday, 21 Aug, 1 Nov, 8 Dec, 24 Dec, 31 Dec; Easter 2026 is 5 Apr, 2027 is 28 Mar; National Heroes Day is 31 Aug 2026 and 30 Aug 2027). Unverified: the implementer checks them against the official proclamation lists before seeding, and the label says simulated. Islamic holidays are left out because the date is set by proclamation each year.
- **The calendar is not pinned to an application.** P1 says in-flight applications keep their configuration version; that is about decision configuration. A timer is operational and computed on read, and the calendar only changes by migration (no editor), so a new version would move open timers once. Accepted and written as A-S9c-4; revisit when the editor exists.
- **The report arithmetic moves to memory.** Fine for the MVP volume, flagged with a `shortcut:` comment (D6).
- **Report figures change meaning.** A median that was 64 h is now 16 h. That is the point of the requirement; the body says `businessDaysOnly` so a client cannot misread it.
- **Time-dependent tests.** Business time depends on the weekday. Every new test sets its own clock or its own instants, and the one s10a test that uses the real clock is re-pinned (D10); nothing relies on the real date.

### D10. Existing tests affected
`apps/api/src/acceptance/s10a/reports.acceptance.spec.ts`: only AC-RPT-05 is edited, to seed on a fixed Tuesday and Wednesday in a week with no holiday (2026-11-17, 2026-11-18) and to override `CLOCK`; its expectations are unchanged (that is AC-HOL-18, and the only edit to an existing acceptance test). The independent `s10a-independent/reports.independent.spec.ts` builds its instants from the real clock too, so its `ago` is fixed on a Thursday noon (`NOW` in `s10a-support.ts`) with the report clock pinned and its two AC-RPT-05 cases start three days back; found when the suite ran on Monday 30 Nov, itself a holiday. AC-RPT-04 in the acceptance spec already seeds from the fixed `T0 = 2026-03-10T09:00Z` (a Tuesday) with trails under 4 h and never reads the real clock, so it is not edited and must still pass as it is. `apps/backoffice/lib/referrals/referral-model.test.ts` keeps its cases (the no-calendar path is the old behaviour) and gains the new ones. `apps/api/src/openapi.spec.ts` route lists gain `GET /holiday-calendar`. The reports screen tests gain the business-time line. The F1, F2, F6, S3, S2b, s8 and s10b/c suites do not read the turnaround or the calendar and run unchanged; the AC-F2-22 UI test passes through the no-calendar path.

## Assumptions (to add to docs/assumptions.md)

| ID | Assumption | AC |
|---|---|---|
| A-S9c-1 | A business day is a whole calendar day in the tenant time zone, Monday to Friday, not a holiday; there are no opening hours. | AC-HOL-05 to 09 |
| A-S9c-2 | One business day is 24 hours of business time, so the A35 target of 24 h keeps its boundary and only the non-business days are skipped. | AC-HOL-08, 15 |
| A-S9c-3 | The seeded calendar is an illustrative list of Philippine national holidays for 2026 and 2027 (Islamic and local holidays omitted), SIMULATED; a year outside it uses weekends only. | AC-HOL-01, 09 |
| A-S9c-4 | The calendar is not pinned to an application: timers are computed on read from the version in force, and a new version (by migration, no editor) moves open timers. | AC-HOL-02, 10 |
| A-S9c-5 | The "due dates" of LND-PLT-005 that the lending code owns are the SLA due instant only. Installment due dates are the core's (ADR-001) and the offer validity is a calendar-day rule-set value (S2b); neither moves. | AC-HOL-17 |
| A-S9c-6 | The turnaround report counts business time for all three stages, not only the referral SLA, because the slice says the report counts business days only. | AC-HOL-14 |

## Worth adding later

The calendar editor under maker-checker with a diff against the version in force (S9 configuration editor), working hours inside a day, a calendar per team or product, breach alerts, and a read model for the turnaround report.
