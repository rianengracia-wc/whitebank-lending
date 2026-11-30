## ADDED Requirements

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
