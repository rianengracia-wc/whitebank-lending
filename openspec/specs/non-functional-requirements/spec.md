# non-functional-requirements Specification

## Purpose
Defines the non-functional behavior proved locally: applications are never lost to an external failure, and the API and the automated decision are fast enough on the test database (PRD module NFR).
## Requirements
### Requirement: The application is saved before any external check runs
Intake SHALL persist the application, its consents and its Submitted history entry in a transaction of its own before the bureau, KYC/AML or core is called, so the application still exists and can be read after an outage or an unexpected failure while deciding (LND-NFR-005, Partial: no component-failure recovery).

#### Scenario: AC-S3-03 the application survives a bureau outage
- **GIVEN** the bureau switch is set to outage
- **WHEN** a loan officer submits Maria's application and then reads it by its id
- **THEN** the application exists with its amount, tenor, consents and a Submitted history entry, and its status is Referred

#### Scenario: AC-S3-03 the application survives an unexpected failure while deciding
- **GIVEN** the decision step fails with an unexpected error after the application was saved
- **WHEN** the loan officer reads the application list
- **THEN** the application exists with status Submitted, the failed request answered 500 with no detail leaked, and a repeat submission is refused as a duplicate open application

#### Scenario: AC-S3-03 an application that fails validation is not saved
- **WHEN** an application with a missing consent is submitted
- **THEN** it is rejected with 422 and no application, consent or history row exists

### Requirement: The main endpoints answer in under 500 ms at p95
A local timing assertion SHALL show the 95th percentile of the response time under 500 ms on the main read and write endpoints (sign-in, list applications, open a case, read a queue, submit an application, accept an offer) on the test database. It SHALL NOT be a load test (LND-NFR-002, Partial, A25).

#### Scenario: AC-S3-31 p95 of the main endpoints is under 500 ms
- **GIVEN** the seeded test database
- **WHEN** each main endpoint is called 40 times in turn through the real API
- **THEN** the 95th percentile of each is under 500 ms and the test prints the measured values

### Requirement: An automated decision completes in under 60 seconds at p95
A local timing assertion SHALL show the 95th percentile of the time from submitting an application to its stored automated decision under 60 seconds, for an approve, a referral and a decline, on the test database. It SHALL NOT be a load test (LND-NFR-003, Partial, A25).

#### Scenario: AC-S3-32 p95 of an automated decision is under 60 seconds
- **GIVEN** the seeded test database
- **WHEN** 30 applications are submitted for Maria, Joel and Ramon in turn
- **THEN** the 95th percentile of the submit-to-decision time is under 60 seconds and the test prints the measured value

#### Scenario: AC-S3-32 an outage decision is also within the limit
- **GIVEN** the bureau switch is set to outage with the per-call timeout at its default of 2 seconds
- **WHEN** an application is submitted
- **THEN** it is decided within 60 seconds, including the 3 attempts and their pauses

