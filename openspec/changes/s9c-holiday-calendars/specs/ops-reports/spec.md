## MODIFIED Requirements

### Requirement: Turnaround and the referral SLA come from case history
The turnaround report SHALL give the median and maximum business time in whole seconds (weekends and the tenant's holidays not counted, LND-PLT-005) for the stages Referred to Recommended, Recommended to an Approved, Declined or Escalated outcome, and Offer accepted to Booked, per stage and per user (the actor who ends the stage), counting only applications that reached its end. SLA compliance SHALL be reported for the referral stage only: the share ended within one business day (86 400 s of business time, A35) and the number still open past it, measured in business time up to now (LND-RPT-002, LND-WF-003). The body SHALL carry `businessDaysOnly: true` and the `calendarVersion` it used.

#### Scenario: AC-RPT-04 the median and maximum are per stage and per user
- **GIVEN** three referrals, started and ended on business days, recommended by one officer after 1, 2 and 9 hours
- **WHEN** the supervisor reads the turnaround
- **THEN** Referred to Recommended shows a median of 2 hours and a maximum of 9 hours, in seconds, and the same figures under that officer

#### Scenario: AC-RPT-05 the SLA boundary is 24 hours of business time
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
