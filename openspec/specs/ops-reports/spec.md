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
The turnaround report SHALL give the median and maximum time in whole seconds for the stages Referred to Recommended, Recommended to an Approved, Declined or Escalated outcome, and Offer accepted to Booked, per stage and per user (the actor who ends the stage), counting only applications that reached its end. SLA compliance SHALL be reported for the referral stage only: the share ended within 24 hours (A35) and the number still open past 24 hours (LND-RPT-002, LND-WF-003).

#### Scenario: AC-RPT-04 the median and maximum are per stage and per user
- **GIVEN** three referrals recommended by one officer after 1, 2 and 9 hours
- **WHEN** the supervisor reads the turnaround
- **THEN** Referred to Recommended shows a median of 2 hours and a maximum of 9 hours, in seconds, and the same figures under that officer

#### Scenario: AC-RPT-05 the SLA boundary is 24 hours
- **GIVEN** one referral ended after exactly 24 hours, one after 24 hours and 1 second, and one still open for 25 hours
- **WHEN** the supervisor reads the turnaround
- **THEN** the first counts as within target, the second and the open one do not, and the open one counts in "open past target"

#### Scenario: AC-RPT-04 a stage without a target shows no SLA
- **WHEN** the supervisor reads the turnaround
- **THEN** the stages other than the referral stage carry turnaround figures and no SLA share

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

### Requirement: The supervisor has one Reports screen
The staff console SHALL give the loan ops supervisor one Reports screen with the three reports, one date range, and a loading, an empty and an error state with a readable message. It SHALL work at phone and desktop widths without horizontal scrolling or hidden actions, and its navigation entry SHALL be shown to the supervisor only (the API enforces access, not the entry).

#### Scenario: AC-RPT-11 the screen shows the reports and its states
- **GIVEN** the supervisor is signed in
- **WHEN** they open Reports at a phone width and at a desktop width, with data, with an empty range and with the API failing
- **THEN** the three reports, the empty message and a readable error message are shown, with no horizontal scrolling

#### Scenario: AC-RPT-11 the entry is for the supervisor
- **WHEN** a loan officer and the supervisor each look at the navigation
- **THEN** only the supervisor sees the Reports entry
