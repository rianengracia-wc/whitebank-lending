## ADDED Requirements

### Requirement: The daily delinquency feed is read through a port with a simulated adapter
The system SHALL read delinquent loans only through a delinquency feed port, never from the loan tables of the booking flow. The feed returns, for an as-of date, each delinquent loan with its account number, borrower name, days past due, overdue amount and outstanding balance as decimal strings, and every result SHALL carry `simulated: true`. The simulated adapter reads its own seeded rows, which are not linked to any application (LND-CLX-001, LND-IH-001, LND-IH-007, ADR-002).

#### Scenario: AC-S8A-01 the feed returns the seeded delinquent loans labelled simulated
- **GIVEN** the seed has run
- **WHEN** the feed is read
- **THEN** it returns four loans including Teresa Villanueva at 34 days past due, each with money as decimal strings and `simulated: true`

### Requirement: The delinquency feed port has failure switches
The feed port SHALL have a failure switch like the other simulated ports, with the modes off, outage and malformed, changed only by the demo operator and only in demo mode. An outage, a malformed reply, or an empty feed while cases are open SHALL make a feed load fail with 503, the code `FEED_UNAVAILABLE` and a readable message, changing nothing; a feed that is back works on the next load (LND-IH-007, ADR-002 R3).

#### Scenario: AC-S8A-27 a feed outage changes nothing
- **GIVEN** loaded cases with contacts and the feed switch set to outage
- **WHEN** Jun loads the feed
- **THEN** the answer is 503 with a readable message, no case, history entry or promise changed, and after the switch is cleared the next load succeeds

#### Scenario: AC-S8A-27 a malformed feed reply is treated as unavailable
- **GIVEN** the feed switch set to malformed
- **WHEN** Jun loads the feed
- **THEN** the answer is 503 and nothing changed

#### Scenario: AC-S8A-27 an empty feed while cases are open is treated as unavailable
- **GIVEN** open cases and a feed that answers with no loans at all
- **WHEN** Jun loads the feed
- **THEN** the answer is 503 with the code `FEED_UNAVAILABLE`, no case is cured and no promise is marked Kept, because one bad reply must not cure every case

#### Scenario: AC-S8A-27 only the demo operator sets the feed switch
- **WHEN** Jun or any other role sets the feed switch, or the demo operator sets it with demo mode off or with an unknown mode
- **THEN** the answer is 403 or a field-level error and the switch is unchanged

#### Scenario: AC-S8A-20 the seeded loans are separate from the booking flow
- **WHEN** the seed has run and the F1, F2 and F6 acceptance suites run
- **THEN** no loan account, schedule or disbursement row exists for the seeded delinquent loans and those suites pass unedited
