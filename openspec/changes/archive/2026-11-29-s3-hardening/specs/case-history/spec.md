## MODIFIED Requirements

### Requirement: History covers the whole journey
The system SHALL record, in one history, the steps Submitted, decided Auto-approved, offer accepted, booking prepared, and booking approved with the status Booked, and SHALL show it to every role that may see the case. For a case escalated to Compliance, every role except Compliance SHALL see each entry's time, actor, action and status change without its note (no reason codes, no screening detail).

#### Scenario: Full F1 journey is readable
- **GIVEN** an application that was submitted, auto-approved, accepted, prepared for booking and approved
- **WHEN** a loan ops user reads its history
- **THEN** all five steps appear in order, ending with the status Booked

#### Scenario: History respects case visibility
- **GIVEN** an application still at Submitted or Auto-approved
- **WHEN** a loan ops user asks for its history
- **THEN** the answer is 403 and nothing is returned

#### Scenario: AC-S3-19 a redacted history for non-Compliance roles
- **GIVEN** Ramon's application is declined and escalated
- **WHEN** a loan officer and then Diane read its history
- **THEN** the loan officer sees the entries without notes and without KO_SANCTIONS, and Diane sees the full notes

## ADDED Requirements

### Requirement: An outage and its retries are recorded in the history
When an external service is unavailable or needs a retry during a decision, the case history SHALL record it with the actor system, the action, the reason (for example "bureau unavailable"), the status before and after, the number of attempts and the label simulated (LND-WF-011, LND-IH-003).

#### Scenario: AC-S3-02 the outage entry has the full set of fields
- **GIVEN** Maria's application was Referred while the bureau was in outage
- **WHEN** staff read its history
- **THEN** the last entry has actor system, an action naming the referral, reason "bureau unavailable", status Submitted before and Referred after, 3 attempts, and the label simulated

#### Scenario: AC-S3-05 a timeout records the attempt count
- **GIVEN** Maria's application was Referred after the bureau timed out
- **WHEN** staff read its history
- **THEN** an entry shows the cause timeout and attempts 3

#### Scenario: AC-S3-07 a retry that worked is visible
- **GIVEN** the bureau failed twice and answered on the third attempt for Maria's application
- **WHEN** staff read its history
- **THEN** it shows a retry entry for each failed attempt and then the normal Decided: auto-approved entry

### Requirement: Every booking failure and retry is recorded
Each failed booking attempt, each automatic retry and each manual retry SHALL append a history entry with the actor, the attempt number, the outcome and the idempotency key reference, in the same transaction as the status change (LND-WF-011, LND-BKG-005).

#### Scenario: AC-S3-14 a failed booking appends entries with attempt numbers
- **GIVEN** the core switch is set to timeout and Ella approves a booking
- **WHEN** staff read the history
- **THEN** there are entries for attempts 1, 2 and 3, each with actor Ella, outcome failed and the idempotency key reference, followed by an entry that the status became Booking failed

#### Scenario: AC-S3-14 a manual retry appends its own entry
- **GIVEN** the application is Booking failed after 3 attempts and the switch is off
- **WHEN** Marco retries the booking
- **THEN** the history shows the next attempt number (4) with actor Marco, outcome booked, the same key reference, and the status change to Booked

#### Scenario: AC-S3-14 a refused retry appends nothing
- **WHEN** a retry is refused with 409 or 403
- **THEN** no history entry is added
