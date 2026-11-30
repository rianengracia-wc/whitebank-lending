## MODIFIED Requirements

### Requirement: The daily delinquency feed is read through a port with a simulated adapter
The system SHALL read delinquent loans only through a delinquency feed port, never directly from the loan tables of the booking flow in lending code. The feed returns, for an as-of date, each delinquent loan with its account number, borrower name, days past due, overdue amount and outstanding balance as decimal strings, a source, and every result SHALL carry `simulated: true`. The simulated adapter reads two sources: its own seeded rows (source `seed`, not linked to any application) and the loans booked through the simulated core that have a missed installment (source `booked`, with the application id and the missed installments; figures taken from the core's schedule). A booked loan with no missed installment SHALL NOT be in the feed (LND-CLX-001, LND-IH-001, LND-IH-007, ADR-002).

#### Scenario: AC-S8A-01 the feed returns the seeded delinquent loans labelled simulated
- **GIVEN** the seed has run and no installment has been marked missed
- **WHEN** the feed is read
- **THEN** it returns four loans including Teresa Villanueva at 34 days past due, each with money as decimal strings, source `seed` and `simulated: true`

#### Scenario: AC-S8B-01 a booked loan with a missed installment is in the feed
- **GIVEN** a loan booked through the simulated core and installment 1 marked missed 35 days ago
- **WHEN** the feed is read
- **THEN** it also returns that loan with source `booked`, the application id, 35 days past due, `simulated: true`, and the four seeded loans unchanged

#### Scenario: AC-S8B-01 a booked loan with no missed installment is absent
- **GIVEN** a booked loan with no missed installment
- **WHEN** the feed is read
- **THEN** it is not in the feed

#### Scenario: AC-S8B-06 the failure switch covers both sources
- **GIVEN** the feed switch is set to outage or malformed
- **WHEN** the feed is read
- **THEN** it fails for the seeded and the booked loans alike
