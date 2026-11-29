## MODIFIED Requirements

### Requirement: Case visibility follows the role
Loan officers SHALL see every application. Approvers SHALL see only applications that have a recommendation. Loan ops and the supervisor SHALL see only applications that have reached Offer accepted or later. Compliance SHALL see only applications escalated to Compliance, and the demo operator SHALL see none. Opening any other application SHALL answer 403 (LND-WF-002, Partial: role queues only; no assignment rules).

#### Scenario: role visibility, loan officer sees every application
- **GIVEN** applications in several statuses
- **WHEN** a loan officer lists applications
- **THEN** all of them are returned

#### Scenario: role visibility, loan ops sees only accepted cases onward
- **GIVEN** one application at Auto-approved and one at Offer accepted
- **WHEN** loan ops lists applications
- **THEN** only the Offer accepted one is returned

#### Scenario: role visibility, loan ops cannot open a case that has not been accepted
- **WHEN** loan ops opens an application that is still Auto-approved
- **THEN** the answer is 403

#### Scenario: AC-F2-07 the approver sees only cases that have a recommendation
- **GIVEN** one Referred application without a recommendation and one Recommended application
- **WHEN** an approver lists applications
- **THEN** only the Recommended one is returned

#### Scenario: AC-F2-07 the approver cannot open a referred case without a recommendation
- **WHEN** an approver opens an application that is Referred or Auto-approved
- **THEN** the answer is 403 and its decision and history are not returned

#### Scenario: AC-F2-07 loan ops cannot open a referred or recommended case
- **WHEN** a loan ops user opens an application that is Referred, Recommended, Approved or Escalated
- **THEN** the answer is 403

#### Scenario: AC-S3-19 Compliance sees only escalated cases
- **GIVEN** one application escalated to Compliance and one Referred application
- **WHEN** Compliance lists applications and opens each
- **THEN** only the escalated one is listed and opening the other answers 403

#### Scenario: AC-S3-24 the demo operator sees no case
- **WHEN** the demo operator lists or opens an application
- **THEN** the answer is 403

## ADDED Requirements

### Requirement: The Compliance and demo operator roles exist and are narrow
The system SHALL have two more seeded roles. Compliance (Diane Yu, A20) is read-only and sees only cases escalated to Compliance. The demo operator (A23) has no case access at all and may only read and change the simulator switches. Every route not listed for them, except sign-in and `GET /auth/me`, SHALL answer 403 for both roles (Compliance reads escalated cases through the general case read routes), changing nothing (LND-PLT-001, LND-CMP-011, ADR-003 R1).

#### Scenario: AC-S3-18 Compliance cannot act on any case
- **WHEN** Compliance tries to create an application, accept an offer, recommend, approve, decline, prepare, approve or retry a booking
- **THEN** each answers 403 and nothing changes

#### Scenario: AC-S3-19 Compliance sees only escalated cases
- **GIVEN** one application escalated to Compliance and one ordinary Referred application
- **WHEN** Compliance lists applications and opens each
- **THEN** only the escalated one is listed and opening the other answers 403

#### Scenario: AC-S3-24 the demo operator has no case access
- **WHEN** the demo operator lists or opens applications, or reads any queue
- **THEN** each answers 403

#### Scenario: AC-S3-21 the new roles sign in and land on a role home
- **WHEN** Diane and the demo operator sign in
- **THEN** each receives a token and a role of compliance or demo_operator, and `GET /auth/me` returns that role

### Requirement: Every route stays closed, with the new routes guarded
The routes added in S3 (`GET /queues/booking-failed`, `POST /applications/{id}/booking/retry`, `GET /queues/compliance`, `GET /applications/{id}/compliance`, `GET /dev/simulators`, `PUT /dev/simulators/{name}`) SHALL each need a valid token and a role, and the exact route list SHALL be asserted by a test (ADR-003 R1).

#### Scenario: AC-S3-21 a new route without a token is 401
- **WHEN** each new route is called without a token
- **THEN** each answers 401

#### Scenario: AC-S3-21 the route list test knows every new route
- **WHEN** the route list test runs
- **THEN** it lists the six new routes with their roles, and no route is open except health and sign-in
