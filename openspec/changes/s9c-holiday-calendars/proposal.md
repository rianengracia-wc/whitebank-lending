## Why

The referral SLA of one business day (A35) is today a flat 24 hours: a referral made on Friday evening reads "3 days ago, past target" on Monday morning, and the s10a turnaround report counts the weekend as waiting time. The PRD asks for holiday calendars and business-day rules per tenant for SLAs and due dates (LND-PLT-005, P1). Built as MVP scope (post-MVP slices count as MVP).

Ticket: none (this project uses no ticket keys). Requirements: LND-PLT-005 (Partial: built except the calendar editor, which is a clause of the requirement dropped whole and named in `docs/deferrals.md`, see D1), applied to LND-WF-003 (SLA timer, stays Partial: no breach alerts) and LND-RPT-002 (turnaround). Acceptance criteria: `docs/acceptance/s9c-holiday-calendars.md` (AC-HOL-01 to 18; Must: 01 to 18).

## What Changes

- **A seeded, versioned, append-only Philippine holiday calendar per tenant** (`holidays` table, `tenant_id` on every row, 2026 and 2027, labelled SIMULATED) and a read-only `GET /holiday-calendar` for any signed-in role.
- **Pure business-day functions in `packages/core`**: is a date a business day, business time between two instants, the due instant of a target of business hours. Day boundaries are in the tenant time zone (`Asia/Manila`). One implementation, used by the API and the screens.
- **The case timer and the referral queue count business time.** The timer shows the target (1 business day, still 24 h of business time), the elapsed business time, the due date and time, and names the days not counted, with the "Simulated calendar" label. Still informational: no alert, block or status change (AC-F2-22).
- **The turnaround report counts business time** for every stage, overall and per user, and the SLA share and the open-past-target count use it. The body gains `businessDaysOnly` and `calendarVersion`; the Reports screen says so.
- **Scope rule: dropped whole, named in `docs/deferrals.md`:** the calendar editor under maker-checker (needs the S9 configuration editor), Islamic and local holidays set by proclamation, business hours inside a day, per-team or per-product calendars, SLA breach alerts, SLA targets for other stages. The calendar is read-only seeded data; a change is a new version by migration.
- **No change to** F1, F2 or F6 outcomes, decisions, statuses, history, offer validity (calendar days, S2b), booking, the core's installment dates, roles or actions. No history entry is written because nothing changes state. No new app, no borrower login. **BREAKING**: none for API callers (the referral queue and application payloads are untouched; the turnaround body gains two fields and its figures are now business time).

## Capabilities

### New Capabilities
- `business-calendar`: the tenant holiday calendar, its read route, and the business-day rules (business time, due instant).

### Modified Capabilities
- `ops-reports`: turnaround and SLA figures are business time (MODIFIED); the Reports screen states it (MODIFIED).
- `staff-workspace`: the referral queue and case timer show business time, the due time and the days not counted (MODIFIED, existing scenarios kept verbatim).

## Impact

- `packages/core` (`shared/holidays.ts`: DTO and pure functions; `shared/dto.ts`: turnaround fields), `packages/base` (`holidays` module: entity, service, controller, migration `1764011000000_holiday_calendar.ts`, seeder and data; `reports.service.ts`: business-time turnaround, injectable clock), `apps/api` (module wiring in `app.module.ts`, route lists in `openapi.spec.ts`), `apps/backoffice` (`lib/resources.ts`, `lib/queries.ts`, BFF allow-list and `server.test.ts` case, `lib/referrals/referral-model.ts`, `lib/reports/reports-model.ts`, the case referral panel, the queue and the Reports screen).
- Tests affected: `apps/api/src/acceptance/s10a/reports.acceptance.spec.ts` (only AC-RPT-05 is re-pinned to a fixed business-day clock; expectations unchanged; AC-RPT-04 already uses a fixed Tuesday and is not edited), `apps/backoffice/lib/referrals/referral-model.test.ts` (new function beside the old), `apps/api/src/openapi.spec.ts` (route lists), the reports screen tests (wording). The F1, F2, F6, S3, S2b, s8 and s10 acceptance suites run unchanged.
- Docs in the same PR: `docs/assumptions.md` (A-S9c-1 onwards; A35 and A49 get a pointer, both say weekends are not modelled), `docs/acceptance/s10a-reports.md` (AC-RPT-05 wording "24 hours, as A35" gets a note that the 24 hours are business time), `docs/STATUS.md`, `docs/ROADMAP.md` (LND-PLT-005 Partial: In, editor deferred; the A-S9c-4 deviation from "in-flight applications keep their config version" is stated for the reviewer to accept), `docs/deferrals.md`, `docs/architecture.md` (the route and the shared functions), `docs/ai-evidence.md`. No change to AGENTS.md, `docs/adr`, `openspec/config.yaml`, agents or skills.
