# ops-reports Specification

## Purpose

Read-only reports for the loan ops supervisor over data the system already holds: the origination funnel, turnaround and the referral SLA, and the decision mix with reason codes and overrides, and the one Reports screen that shows them (LND-RPT-001 to 003).
## Requirements
### Requirement: The origination funnel counts applications by stage reached
The funnel report SHALL count, by product and for an optional date range on the submission time, the applications submitted, referred, approved (Auto-approved or Approved), declined and booked, where an application counts for a stage when its case history reached it. With no range it SHALL cover all time; with no applications it SHALL return zero counts. A range whose `to` is before `from`, or a date that is not an ISO date, SHALL be refused with 400 (LND-RPT-001).

#### Scenario: AC-RPT-01 the counts follow the stages reached
- **GIVEN** one application auto-approved and booked, one referred then approved, and one declined
- **WHEN** the supervisor reads the funnel
- **THEN** submitted is 3, referred is 1, approved is 2, declined is 1 and booked is 1, under the product of each

#### Scenario: AC-RPT-02 a bad range is refused
- **WHEN** the supervisor reads the funnel with `to` before `from`, and then with `from=yesterday`
- **THEN** each answers 400 with a readable problem and nothing changes

#### Scenario: AC-RPT-03 an empty range returns zeros
- **GIVEN** no application was submitted in the range
- **WHEN** the supervisor reads the funnel
- **THEN** the answer is 200 with every count 0

### Requirement: Turnaround and the referral SLA come from case history
The turnaround report SHALL give the median and maximum business time in whole seconds (weekends and the tenant's holidays not counted, LND-PLT-005) for the stages Referred to Recommended, Recommended to an Approved, Declined or Escalated outcome, and Offer accepted to Booked, per stage and per user (the actor who ends the stage), counting only applications that reached its end. SLA compliance SHALL be reported for the referral stage only: the share ended within one business day (86 400 s of business time, A35) and the number still open past it, measured in business time up to now (LND-RPT-002, LND-WF-003). The body SHALL carry `businessDaysOnly: true` and the `calendarVersion` it used.

#### Scenario: AC-RPT-04 the median and maximum are per stage and per user
- **GIVEN** three referrals, started and ended on business days, recommended by one officer after 1, 2 and 9 hours
- **WHEN** the supervisor reads the turnaround
- **THEN** Referred to Recommended shows a median of 2 hours and a maximum of 9 hours, in seconds, and the same figures under that officer

#### Scenario: AC-RPT-05 the SLA boundary is 24 hours
- **GIVEN** on business days, one referral ended after exactly 24 hours, one after 24 hours and 1 second, and one still open for 25 hours
- **WHEN** the supervisor reads the turnaround
- **THEN** the first counts as within target, the second and the open one do not, and the open one counts in "open past target"

#### Scenario: AC-RPT-04 a stage without a target shows no SLA
- **WHEN** the supervisor reads the turnaround
- **THEN** the stages other than the referral stage carry turnaround figures and no SLA share

#### Scenario: AC-HOL-14 a weekend is not turnaround
- **GIVEN** a referral started Friday 2026-11-20 17:00 and recommended Monday 2026-11-23 09:00 Manila
- **WHEN** the supervisor reads the turnaround
- **THEN** Referred to Recommended shows 57 600 s (16 h) for that referral, the body says `businessDaysOnly: true` with the calendar version, and a Recommended to Approved stage over the same weekend is also in business time

#### Scenario: AC-HOL-15 the SLA counts business time
- **GIVEN** a referral started Friday 2026-11-20 10:00 and ended Monday 2026-11-23 09:00 (more than 24 clock hours, 23 business hours), one ended at 24 business hours + 1 second, and one open since Friday 17:00 read on Monday 09:00 (16 business hours)
- **WHEN** the supervisor reads the turnaround
- **THEN** the first is within target, the second is not, and the open one is not counted as past target

### Requirement: The decision mix counts outcomes, reason codes and overrides
The decision-mix report SHALL count decision records by outcome (auto-approved, declined, referred), reason codes by code for declines and referrals, and overridden cases once each (every recommendation is made on a referral and carries an override reason, AC-F2-10). An escalated sanctions decline SHALL count under one generic code and SHALL NOT expose KO_SANCTIONS or screening detail (LND-RPT-003, LND-CMP-005, LND-CMP-006).

#### Scenario: AC-RPT-06 outcomes and overrides are counted
- **GIVEN** one auto-approved, one declined and two referred applications, one of which was recommended against the automated outcome with an override reason
- **WHEN** the supervisor reads the decision mix
- **THEN** the outcomes are 1, 1 and 2, and overridden is 1

#### Scenario: AC-RPT-07 reason codes are counted by code
- **GIVEN** two referrals with RF_THIN_FILE (one also RF_AMOUNT_ABOVE_LIMIT) and a decline with SC_LOW_SCORE
- **WHEN** the supervisor reads the decision mix
- **THEN** RF_THIN_FILE is 2, RF_AMOUNT_ABOVE_LIMIT is 1 and SC_LOW_SCORE is 1

#### Scenario: AC-RPT-08 an escalated sanctions decline shows no sanctions code
- **GIVEN** Ramon's sanctions decline is escalated to Compliance
- **WHEN** the supervisor reads the decision mix
- **THEN** it counts as one decline under the generic code, KO_SANCTIONS and the word sanctions appear nowhere in the answer, and F6's own behavior is unchanged

#### Scenario: AC-CMP-05 related-party referrals are counted like any code
- **GIVEN** two applications referred with RF_RELATED_PARTY
- **WHEN** the supervisor reads the decision mix
- **THEN** RF_RELATED_PARTY is 2

### Requirement: Only the supervisor reads the reports, and only by GET
Each report route SHALL be open to the loan ops supervisor only and SHALL return aggregates, never a per-application row, so the supervisor's case visibility rule does not apply to them; any other signed-in role SHALL get 403 and an unauthenticated call 401, changing nothing. The report routes SHALL offer GET only; any other method SHALL be refused and change nothing (LND-CMP-011, ADR-003).

#### Scenario: AC-RPT-09 other roles are refused
- **WHEN** a loan officer, an approver, loan ops, compliance and the demo operator each read each report, and then an unauthenticated caller does
- **THEN** the signed-in roles get 403, the unauthenticated caller gets 401, and no data is returned

#### Scenario: AC-RPT-10 a write method is refused
- **WHEN** the supervisor sends POST, PUT, PATCH and DELETE to a report route
- **THEN** each is refused and no application, decision or history entry changes

### Requirement: The collections performance report gives contact, promise, cure and recovery figures
The supervisor SHALL be able to read `GET /reports/collections-performance`, covering the collection cases created in an optional date range (UTC days, as the other reports; no range means all cases), whatever their source. It SHALL give, by bucket and in total: the contact rate (contacts that reached the borrower, that is with outcome reached, promise to pay or refused to pay, over all contacts logged), the promise-kept rate (Kept over Kept plus Broken, Open promises counted apart), the cure rate (cured cases over cases) and recovery (the overdue amount of cured cases against the overdue amount of all cases, and their ratio), with the counts and amounts behind each rate. Counts SHALL be integers, money exact decimal strings, rates decimal strings of 4 digits, and a rate whose denominator is 0 SHALL be `null`, never 0. Totals SHALL equal the sum of the bucket rows. The body SHALL say `simulated: true` and SHALL carry no account number, borrower name, note, collector name or case id. A report over fewer than 10 cases SHALL carry `lowVolume: true` (LND-RPT-005, LND-IH-007).

#### Scenario: AC-RPT5-01 the contact rate counts contacts that reached the borrower
- **GIVEN** four contacts logged on the cases, three with outcome reached, promise to pay or refused to pay and one with no answer
- **WHEN** the supervisor reads the report
- **THEN** contacts is 4, reached is 3 and the contact rate is "0.7500"

#### Scenario: AC-RPT5-02 the promise-kept rate leaves open promises out
- **GIVEN** one Kept, one Broken and one Open promise
- **WHEN** the supervisor reads the report
- **THEN** promises is 3, kept 1, broken 1, open 1 and the promise-kept rate is "0.5000"

#### Scenario: AC-RPT5-03 the cure rate is cured cases over cases
- **GIVEN** four cases of which one is Cured
- **WHEN** the supervisor reads the report
- **THEN** cases is 4, cured is 1 and the cure rate is "0.2500"

#### Scenario: AC-RPT5-04 recovery is summed exactly
- **GIVEN** cured cases with overdue amounts 3250.00 and 8400.50 and one open case with 21300.00
- **WHEN** the supervisor reads the report
- **THEN** recovered is "11650.50", overdue is "32950.50" and no amount is a float

#### Scenario: AC-RPT5-05 rows by bucket add up to the totals
- **GIVEN** cases in the buckets 1-30, 31-60 and 90+
- **WHEN** the supervisor reads the report
- **THEN** three bucket rows are listed, a bucket with no case is not, and every total equals the sum of its column

#### Scenario: AC-RPT5-06 the range selects cases by creation day and a bad range is refused
- **GIVEN** one case created on 2026-11-10 and one on 2026-11-20
- **WHEN** the supervisor reads the report with from 2026-11-15, and then with `to` before `from`, and then with `from=yesterday`
- **THEN** the first counts one case and each bad range answers 400 with a readable problem, changing nothing

#### Scenario: AC-RPT5-07 no case gives zeros and null rates
- **GIVEN** no collection case in the range
- **WHEN** the supervisor reads the report
- **THEN** the answer is 200 with every count 0, every amount "0.00" and every rate null

#### Scenario: AC-RPT5-07 a rate with no denominator is null while the others show
- **GIVEN** cases with no contact and no resolved promise
- **WHEN** the supervisor reads the report
- **THEN** the contact rate and the promise-kept rate are null and the cure rate is a number

#### Scenario: AC-RPT5-08 few cases are flagged
- **GIVEN** 9 cases, and then 10 cases
- **WHEN** the supervisor reads the report each time
- **THEN** lowVolume is true for 9 and false for 10, and no figure is padded

#### Scenario: AC-RPT5-09 the report is simulated and has no personal data
- **WHEN** the supervisor reads the report over the seeded Teresa Villanueva case after a feed load and a contact with a note
- **THEN** the body has `simulated: true` and contains no account number, borrower name, note, collector name or case id

### Requirement: Only the supervisor reads the collections performance report, and only by GET
The route SHALL be open to the loan ops supervisor only; any other signed-in role, the Collections role included, SHALL get 403 and an unauthenticated call 401, changing nothing. No role gains or loses an action. The route SHALL offer GET only; any other method SHALL be refused and change nothing (LND-CMP-011, ADR-003).

#### Scenario: AC-RPT5-10 other roles are refused
- **WHEN** a loan officer, an approver, loan ops, compliance, collections and the demo operator each read the report, and then an unauthenticated caller does
- **THEN** the signed-in roles get 403, the unauthenticated caller gets 401, and no data is returned

#### Scenario: AC-RPT5-11 a write method is refused
- **WHEN** the supervisor sends POST, PUT, PATCH and DELETE to the route
- **THEN** each is refused and no case, contact or promise changes

### Requirement: The supervisor has one Reports screen
The staff console SHALL give the loan ops supervisor one Reports screen with the four reports (origination funnel, turnaround, decision mix and collections performance), one date range, and for each report its own loading, empty and error states with a readable message, so one failing report never hides the others. The turnaround section SHALL say that its figures are business time with weekends and holidays not counted, name the calendar version and say "Simulated calendar". The collections performance section SHALL show the four rates with the counts behind them, the recovery amounts, a table by bucket, the "Simulated" label and a note when the figures cover few cases. The screen SHALL work at phone and desktop widths without horizontal scrolling or hidden actions, and its navigation entry SHALL be shown to the supervisor only (the API enforces access, not the entry).

#### Scenario: AC-RPT-11 the screen shows the reports and its states
- **GIVEN** the supervisor is signed in
- **WHEN** they open Reports at a phone width and at a desktop width, with data, with an empty range and with the API failing
- **THEN** the four reports, the empty message and a readable error message are shown, with no horizontal scrolling

#### Scenario: AC-RPT-11 the entry is for the supervisor
- **WHEN** a loan officer and the supervisor each look at the navigation
- **THEN** only the supervisor sees the Reports entry

#### Scenario: AC-RPT5-12 the collections section shows its figures and says simulated
- **GIVEN** the supervisor opens Reports over four simulated cases
- **WHEN** the collections performance section loads
- **THEN** it shows the rates with their counts, the recovery amounts, the bucket table, "Simulated" and a note that the rates cover few cases; with no case it shows the empty message, and if only that report fails it shows an error with a retry while the other three still show

#### Scenario: AC-HOL-16 the turnaround says it is business time
- **GIVEN** the supervisor opens Reports
- **WHEN** the turnaround section loads
- **THEN** it says the figures are business time, that weekends and holidays are not counted, names the calendar version and shows "Simulated calendar"

