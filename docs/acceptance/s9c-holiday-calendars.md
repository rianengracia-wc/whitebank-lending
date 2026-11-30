# Holiday calendars and business-day rules (S9c)

Priority: Must = the slice does not ship without it; Should = cut first if time runs short.

Slice: S9c. Source: PRD LND-PLT-005 (Holiday calendars and business-day rules per tenant for SLAs and due dates, P1), with LND-WF-003 and LND-RPT-002 (the SLA and the turnaround that the rule is applied to). Post-MVP, so there is no Mechanics (CH-n) reference. Read in `../whitebank-lending-references/references/WhiteBank Lending PRD.md`, section 06 (platform requirements, LND-PLT-005; work management, LND-WF-003; reports, LND-RPT-002).
Keys as in f1-auto-approve.md. All services SIMULATED. S/I/U = success / invalid input / unauthorized test required.
The calendar is SIMULATED seed data (an illustrative list of Philippine holidays, not an official proclamation). Nothing here changes AC-F1-*, AC-F2-* or AC-S3-* behavior: no decision, status, offer validity or installment date moves.

Definitions used below. A **business day** is a calendar day in the tenant time zone (`Asia/Manila`) that is not a Saturday, not a Sunday and not a holiday in the tenant's active calendar. **Business time** between two instants is the elapsed time that falls on business days; the time inside a non-business day is not counted. **One business day** is 24 hours of business time, so the 24 h target of A35 keeps its boundary and only skips the non-business days.

## The calendar (LND-PLT-005)
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-HOL-01 | `GET /holiday-calendar` returns the tenant's active calendar: `version`, `timeZone`, `simulated: true` and the holidays, each with an ISO `date`, a `name` and a `kind` (`regular` or `special_non_working`), sorted by date. The seed covers 2026 and 2027 and includes 2026-11-30 Bonifacio Day and 2026-12-25 Christmas Day (regular) and 2026-12-24 Christmas Eve (special non-working). | LND-PLT-005 | S | Must |
| AC-HOL-02 | The calendar is per tenant: every holiday row carries `tenant_id`, the route returns the calendar of the caller's tenant only, and the version in force is the highest active version of that tenant. A second tenant's rows, or a lower version, never appear. | LND-PLT-005 | S | Must |
| AC-HOL-03 | Holiday rows are append-only: an UPDATE or DELETE on them is rejected by the database. A change of the calendar is a new, higher version (as AC-S9A rule sets), never an edit of rows in force. | LND-PLT-005, LND-PC-005 | S | Must |
| AC-HOL-04 | Any signed-in role can read the calendar (the case timer needs it for every staff role); no token gets 401. The route accepts GET only: POST, PUT, PATCH and DELETE are rejected and no row changes. | LND-PLT-005, LND-CMP-011 | S, U | Must |

## Business-day rules (shared pure functions)
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-HOL-05 | Saturdays and Sundays are never business days, and neither is a holiday of the calendar. A holiday that falls on a weekend does not count twice. | LND-PLT-005 | S | Must |
| AC-HOL-06 | Business time between two instants skips non-business days. From Friday 2026-11-27 17:00 to Tuesday 2026-12-01 09:00 (Manila) it is 16 h, because Saturday, Sunday and Monday 2026-11-30 (Bonifacio Day) are skipped (7 h on Friday after 17:00, 9 h on Tuesday). The same span with no holiday on the Monday is 7 h + 24 h + 9 h = 40 h; both are tested. | LND-PLT-005 | S | Must |
| AC-HOL-07 | Instants are placed in the tenant time zone, not UTC: 2026-11-27T17:00:00Z is Saturday 01:00 in Manila and its first hour is not business time. | LND-PLT-005, LND-PLT-003 | S | Must |
| AC-HOL-08 | The due instant of a target of n business hours from a start is the first instant at which the business time since the start reaches the target; it skips weekends and holidays. A start of Friday 2026-11-27 10:00 (Manila) with 24 h of business time is due Tuesday 2026-12-01 10:00 when Monday is a holiday. For every start and target, business time from the start to the due instant equals the target. | LND-PLT-005, LND-WF-003 | S | Must |
| AC-HOL-09 | Edge cases never raise: an end before the start gives 0 (never negative), equal instants give 0, a start on a non-business day counts from the next business day, and a date outside the calendar's years uses weekends only. | LND-PLT-005 | S, I | Must |

## SLA timer on the case and the queue (LND-WF-003, Partial as before)
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-HOL-10 | The referral timer on the case shows the target of one business day, the elapsed business time, the due date and time, and names the days it did not count ("Not counted: Sat 28 Nov, Sun 29 Nov, Mon 30 Nov (Bonifacio Day)") with the "Simulated calendar" label. A referral of Friday evening read on Monday morning therefore reads a few hours, not 3 days. | LND-PLT-005, LND-WF-003 | UI test | Must |
| AC-HOL-11 | The timer stays informational (AC-F2-22): past the due instant it says so in words, and nothing is blocked, alerted or changed in status. | LND-WF-003 | UI test | Must |
| AC-HOL-12 | The referral queue row shows the business elapsed time and the target of one business day, from the same function as the case timer, so the two never disagree. | LND-WF-003 | UI test | Must |
| AC-HOL-13 | If the calendar cannot be loaded, the case and the queue show the elapsed clock time as before with no alert, error or blocked action, and the existing alert-counting tests stay green. | LND-WF-003 | UI test | Must |

## Turnaround report (LND-RPT-002)
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-HOL-14 | Turnaround for every stage (Referred to Recommended, Recommended to an outcome, Offer accepted to Booked), overall and per user, is business time in whole seconds; the body says `businessDaysOnly: true` and the `calendarVersion` used. A referral started Friday 2026-11-20 17:00 and recommended Monday 2026-11-23 09:00, over a weekend, shows 16 h (57 600 s), not 64 h. | LND-RPT-002, LND-PLT-005 | S | Must |
| AC-HOL-15 | SLA compliance uses business time: ended within target when business time is at most 86400 s, not within at 86401 s; a referral spanning a weekend and ended in under 24 business hours counts as within although more than 24 clock hours passed. The open-past-target count uses the business time up to now. The boundary of AC-RPT-05 (24 h and 24 h + 1 s) holds on business days. | LND-RPT-002, LND-WF-003 | S | Must |
| AC-HOL-16 | The Reports screen says the turnaround is business time and that weekends and holidays are not counted, names the calendar version and says "Simulated calendar". | LND-RPT-002 | UI test | Must |

## Non-regression
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-HOL-17 | The F1, F2 and F6 (S3) acceptance suites and the personas pass unedited. Decisions, statuses, history, the offer validity (calendar days, AC-S2B-*), the booking and the core's installment dates are unchanged; no role or action is added or removed. | LND-PLT-005 | Existing suites | Must |
| AC-HOL-18 | The s10a SLA tests that read the real clock are the only existing tests edited: AC-RPT-05 in `s10a/reports.acceptance.spec.ts` and the independent `s10a-independent/reports.independent.spec.ts` (its `ago` is fixed on a Thursday noon and the report clock is pinned), so they no longer depend on the weekday of the run. Their expectations are unchanged; the independent AC-RPT-05 cases start three days back instead of five so every instant is a business day. AC-RPT-04 in the acceptance spec already uses a fixed Tuesday and passes unedited. | LND-RPT-002 | Existing suites | Must |

## Deferred (whole requirements, not built, not partly built)
- An editor for the holiday calendar under maker-checker (add, remove and approve holidays, publish a new version): it needs the configuration editor (S9 rest). The calendar is a seeded, versioned, append-only list; a new version is a migration. Named in `docs/deferrals.md`.
- Islamic holidays whose date is set by proclamation each year, and local or regional holidays: the seed lists the fixed and the proclaimed national dates only.
- Business hours inside a day (for example 09:00 to 17:00) and per-team or per-product calendars: a business day here is a whole calendar day.
- SLA breach alerts and escalation (LND-WF-003 stays Partial) and SLA targets for stages other than referral.
- Offer validity and installment due dates stay calendar days: the first is a versioned rule-set value (S2b), the second comes from the core (ADR-001).
