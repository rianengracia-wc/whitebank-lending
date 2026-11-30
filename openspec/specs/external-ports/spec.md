# external-ports Specification

## Purpose
Defines how the lending system reaches the credit bureau, KYC/AML, core banking and disbursement systems: only through ports with deterministic simulated adapters, always labelled simulated. This is a new capability.
## Requirements
### Requirement: External systems are reached only through ports
Feature modules SHALL reach the credit bureau, KYC/AML, core banking and disbursement systems only through their ports: bureau pull, KYC/AML screen, core customer lookup and loan account creation, and disbursement (LND-IH-001).

#### Scenario: AC-F1-12 decisioning reads bureau and customer data through ports
- **GIVEN** Maria's application is being decided
- **WHEN** the system needs her bureau file, sanctions flag and income
- **THEN** it obtains them from the bureau, KYC/AML and core ports and from no other source

#### Scenario: AC-F1-12 bureau result carries the decision inputs
- **GIVEN** Maria's applicant id
- **WHEN** the bureau port is called
- **THEN** it returns the file type, monthly obligations, existing default flag, delinquencies in the last 12 months, years of credit history and the raw response

#### Scenario: AC-F1-12 KYC/AML and core results carry the decision inputs
- **GIVEN** Maria's applicant id
- **WHEN** the KYC/AML and core ports are called
- **THEN** KYC/AML returns the kyc result, sanctions hit flag, fraud level and raw response, and the core returns name, date of birth, monthly income and years of employment

### Requirement: Core and disbursement calls are idempotent on a key
The core port's loan account creation and the disbursement port SHALL accept an idempotency key, and a repeated call with the same key SHALL return the original result instead of acting twice (LND-IH-001 and ADR-004 R5; loan-booking specifies the booking behavior).

#### Scenario: AC-F1-26 repeated disbursement returns the same result
- **GIVEN** a disbursement made with idempotency key K
- **WHEN** the disbursement port is called again with key K
- **THEN** it returns the same disbursement id and status and no second disbursement exists

#### Scenario: AC-F1-26 repeated account creation returns the same account
- **GIVEN** a loan account created with idempotency key K
- **WHEN** the core port creates an account again with key K
- **THEN** it returns the same account number and schedule

### Requirement: Simulated adapters are deterministic per persona
Each simulated adapter SHALL return the same result for the same applicant id every time, driven by seeded personas: Maria Santos and test personas for age 19, an existing default, debt-to-income 50% and a sanctions hit (LND-IH-007).

#### Scenario: AC-F1-12 Maria's data is stable
- **GIVEN** Maria's applicant id
- **WHEN** the adapters are called twice
- **THEN** both calls return identical results, including age 36, monthly income 90,000.00 and monthly obligations 16,200.00

#### Scenario: AC-F1-11 test personas trigger their knockout
- **GIVEN** the personas for age 19, existing default, debt-to-income 50% and sanctions hit
- **WHEN** each persona's application is decided
- **THEN** each is declined by its matching knockout: KO_AGE, KO_DEFAULT, KO_DTI and KO_SANCTIONS

#### Scenario: AC-F1-11 each persona hits only its own knockout
- **GIVEN** a test persona
- **WHEN** its application is decided
- **THEN** only the intended knockout fails and every other knockout passes

### Requirement: Simulated results are labelled simulated
Every port result SHALL carry the flag simulated true, and every result shown in the UI, the decision record and the case history, or built from one, SHALL be labelled simulated (LND-IH-008).

#### Scenario: AC-F1-15 port result carries the flag
- **GIVEN** any call to the bureau, KYC/AML, core or disbursement port
- **WHEN** the result is returned
- **THEN** it includes simulated true

#### Scenario: AC-F1-15 decision record is labelled
- **GIVEN** a decision built from port results
- **WHEN** staff read the decision record
- **THEN** it is labelled simulated

#### Scenario: AC-F1-15 UI and case history are labelled
- **GIVEN** a case showing bureau data, a decision or a booking result
- **WHEN** staff open the case view and its history
- **THEN** each such result is labelled simulated

### Requirement: Raw simulated responses are stored with the check result
The raw simulated response of each bureau and KYC/AML check SHALL be stored with the check result and SHALL NOT be changed afterward (LND-IH-004).

#### Scenario: AC-F1-15 raw response is stored
- **GIVEN** Maria's application has been decided
- **WHEN** staff read the stored bureau and KYC/AML check results
- **THEN** each includes the raw simulated response as returned by the port

#### Scenario: AC-F1-15 raw response is not rewritten
- **GIVEN** a stored check result
- **WHEN** the decision is replayed
- **THEN** the stored raw response is unchanged

### Requirement: A thin-file persona is available for the referral flow
The simulated bureau SHALL return a thin file for Joel Reyes, deterministically, with a clean KYC and AML result, so the referral flow is repeatable. The result SHALL be labelled simulated and its raw response stored with the check result like any other (LND-IH-007).

#### Scenario: AC-F2-01 Joel's bureau answer is thin and repeatable
- **WHEN** the simulated bureau is asked about Joel twice
- **THEN** both answers have a thin file and identical content, labelled simulated, and the stored check result holds the raw response

### Requirement: Each simulated port has failure switches
The simulated bureau, KYC/AML and core SHALL each have a switch with the modes off, outage, timeout and malformed; the core SHALL also have the mode failure after commit. An optional call count SHALL make a mode apply to that many calls only and then clear itself, so a transient failure can be shown. A switch in mode off SHALL leave the persona behavior unchanged (LND-IH-007, ADR-002 R3).

#### Scenario: AC-S3-30 a mode changes the port's behavior and off restores it
- **GIVEN** the bureau switch is set to outage
- **WHEN** the bureau port is called
- **THEN** the call fails as unavailable, and after the switch is set to off the same call returns Maria's file again

#### Scenario: AC-S3-07 a switch with a call count clears itself
- **GIVEN** the bureau switch is set to outage for 1 call
- **WHEN** the bureau port is called twice
- **THEN** the first call fails and the second returns the persona's file

#### Scenario: AC-S3-30 the core has a failure-after-commit mode
- **GIVEN** the core switch is set to failure after commit
- **WHEN** a loan account is created with key K
- **THEN** the call fails, and the account for key K already exists in the core

### Requirement: Only the demo operator changes the switches, and only in demo mode
The simulator switches SHALL be read and changed through `GET /dev/simulators` and `PUT /dev/simulators/{name}`, allowed only to the demo operator (A23). When demo mode is off, the demo operator SHALL be refused with 403 and the switches SHALL stay as they were (LND-IH-007, ADR-002 R5, ADR-003 R1).

#### Scenario: AC-S3-24 the demo operator sets a switch
- **GIVEN** demo mode is on
- **WHEN** the demo operator sets the bureau switch to outage
- **THEN** the answer is 200 and the switch state shows the bureau in outage

#### Scenario: AC-S3-24 demo mode off refuses the change
- **GIVEN** demo mode is off
- **WHEN** the demo operator sets the bureau switch to outage
- **THEN** the answer is 403 with a readable message and the switch state is unchanged

#### Scenario: AC-S3-24 no other role can read or change a switch
- **WHEN** a loan officer, an approver, loan ops, the supervisor or Compliance reads or sets a switch
- **THEN** each answers 403 and nothing changes, and a call without a token answers 401

### Requirement: An unknown switch name or mode is rejected
A request naming a switch that does not exist, a mode that does not exist for that switch, or a call count that is not a positive whole number SHALL be rejected with a field-level problem JSON error, and the current switch state SHALL stay as it was (LND-IH-007).

#### Scenario: AC-S3-29 an unknown switch name is rejected
- **WHEN** the demo operator sets a switch named "payments"
- **THEN** the answer is 404 or 422 with a readable message and no switch changes

#### Scenario: AC-S3-29 an unknown mode is rejected
- **WHEN** the demo operator sets the bureau switch to mode "explode", or the bureau to failure after commit
- **THEN** the answer is 422 with the field "mode" in the error list and the state is unchanged

#### Scenario: AC-S3-29 a bad call count is rejected
- **WHEN** the demo operator sets the bureau switch to outage for 0 calls, or for "two" calls
- **THEN** the answer is 422 with the field "times" in the error list and the state is unchanged

### Requirement: External calls have a timeout and a bounded retry
Every bureau, KYC/AML and core call SHALL be made with a per-call timeout (2 seconds by default, configurable) and, when it fails by outage or timeout, SHALL be retried up to 3 attempts in all with a short pause (A21). A malformed reply SHALL NOT be retried. After the last attempt the failure SHALL be reported to the caller as unavailable, with the number of attempts (LND-IH-003, Partial: no circuit breaker).

#### Scenario: AC-S3-05 a call that exceeds the timeout is retried up to the bound
- **GIVEN** the bureau switch is set to timeout
- **WHEN** a bureau call is made with a timeout of 50 ms
- **THEN** it is attempted 3 times, then fails as unavailable with attempts 3

#### Scenario: AC-S3-07 a failure that clears within the bound lets the call succeed
- **GIVEN** the bureau switch is set to outage for 2 calls
- **WHEN** a bureau call is made
- **THEN** the third attempt succeeds, the persona's file is returned, and the result reports attempts 3

#### Scenario: AC-S3-05 an outage that outlasts the bound is not retried again
- **GIVEN** the bureau switch is set to outage with no call count
- **WHEN** a bureau call is made
- **THEN** exactly 3 attempts are made and the call fails as unavailable

### Requirement: A malformed reply is treated as unavailable
Each port's reply SHALL be checked against its contract before it is used. A reply that does not match SHALL be treated as unavailable, SHALL NOT cause a server error, and its raw content SHALL be kept so it can be stored with the check result (LND-IH-007, LND-IH-004).

#### Scenario: AC-S3-06 a malformed bureau reply is reported as unavailable with the raw reply
- **GIVEN** the bureau switch is set to malformed
- **WHEN** a bureau call is made
- **THEN** it fails as unavailable with cause malformed after one attempt, and the failure carries the raw reply

#### Scenario: AC-S3-06 a reply with a missing or wrong field is malformed
- **WHEN** the bureau reply validator receives a reply whose file is "banana", or that has no monthly obligations, or whose monthly obligations is a number
- **THEN** each is rejected as malformed and a valid reply passes

### Requirement: One conformance suite per port runs against its simulator
There SHALL be one conformance suite for each of the bureau, KYC/AML and core ports. Each SHALL run against its simulator, including its outage, timeout and malformed modes (and the core's failure after commit), and SHALL be written against the port contract only, so a real adapter can run the same suite (LND-IH-009).

#### Scenario: AC-S3-30 the bureau suite passes against the simulator
- **WHEN** the bureau conformance suite runs against the simulated bureau
- **THEN** it checks the result shape, the simulated flag, determinism per persona, and outage, timeout and malformed handling, and every check passes

#### Scenario: AC-S3-30 the KYC/AML suite passes against the simulator
- **WHEN** the KYC/AML conformance suite runs against the simulated KYC/AML
- **THEN** it checks the result shape, the simulated flag, determinism, the sanctions persona, and outage, timeout and malformed handling, and every check passes

#### Scenario: AC-S3-30 the core suite passes against the simulator
- **WHEN** the core conformance suite runs against the simulated core
- **THEN** it checks customer lookup, account creation and its schedule, idempotency on the key, and outage, timeout, malformed and failure after commit (a repeat call with the same key returns the existing account), and every check passes

### Requirement: The simulated KYC/AML result can mark a related party
The KYC/AML port result MAY carry a boolean `relatedParty`; when it is absent it SHALL mean false, so every existing persona and caller is unchanged. A value that is not a boolean SHALL be a malformed reply and be treated as unavailable (malformed replies requirement). One test persona SHALL be a related party, with an otherwise clean KYC/AML result, deterministic and labelled simulated like the others. The existing persona answers (Maria, Joel, Ramon) SHALL NOT change (LND-CMP-006, LND-IH-007).

#### Scenario: AC-CMP-01 the related-party persona is repeatable
- **WHEN** the simulated KYC/AML is asked about the related-party persona twice
- **THEN** both answers mark a related party with identical content, labelled simulated

#### Scenario: AC-CMP-06 the existing personas are not related parties
- **WHEN** the simulated KYC/AML is asked about Maria, Joel and Ramon
- **THEN** none is marked as a related party and their answers are the same as before

#### Scenario: AC-CMP-01 a malformed flag is unavailable, not a referral for a related party
- **GIVEN** a KYC/AML reply whose `relatedParty` is the text "yes"
- **WHEN** the reply is checked
- **THEN** it is malformed and the application is handled as KYC/AML unavailable

### Requirement: Virus scanning and document storage are reached only through ports
Feature modules SHALL reach virus scanning and the document store only through the virus-scan port and the document-storage port in `packages/contracts`. The scan port has a deterministic SIMULATED adapter (a file containing the EICAR test string is infected, any other is clean) whose results carry `simulated: true`, with a `virus_scan` failure switch (outage, timeout, malformed) changeable only through the dev-only simulator endpoint, like the other adapters (ADR-002 R3, R5); the storage port has a database adapter. A scan call SHALL go through the integration service (timeout and bounded retry, ADR-006), and a result that is not clean or not well formed SHALL never lead to a stored document.

#### Scenario: AC-S5A-06 the scan port result is labelled simulated
- **GIVEN** the simulated scan adapter
- **WHEN** it scans a clean file and a file containing the EICAR test string
- **THEN** it returns clean and infected, and both results carry `simulated: true`

#### Scenario: AC-S5A-11 the storage port never overwrites
- **GIVEN** the database storage adapter holding an object
- **WHEN** a put is made again for the same case and type
- **THEN** it returns a new storage key, and the first object is unchanged

#### Scenario: AC-S5A-07 the scan switch is set only through the dev endpoint
- **GIVEN** demo mode is on
- **WHEN** the demo operator sets `virus_scan` to outage, timeout or malformed, and anyone else, or a call with demo mode off, tries the same
- **THEN** the demo operator's call succeeds and shows in `GET /dev/simulators`, the others are refused, and the three existing switches are unchanged

#### Scenario: AC-S5A-07 the scan call is bounded and fails closed
- **GIVEN** the `virus_scan` switch is set to outage, timeout or malformed
- **WHEN** an upload calls it through the integration service
- **THEN** it is attempted the configured number of times and the upload ends in a port-unavailable error with nothing stored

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

