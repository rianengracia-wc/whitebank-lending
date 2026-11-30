## MODIFIED Requirements

### Requirement: Role permissions are enforced on the server
The API SHALL check the caller's role on every action and answer 403, changing nothing, when the role is not allowed. A loan officer creates applications and accepts offers; only loan ops prepares bookings; only the supervisor approves a booking (LND-CMP-011, ADR-003).

#### Scenario: AC-F1-03 a loan officer cannot prepare or approve a booking
- **WHEN** a loan officer calls the prepare-booking or approve-booking action with a valid token
- **THEN** each answers 403 and no booking, status or history entry changes

#### Scenario: AC-F1-03 an approver cannot prepare or approve a booking
- **WHEN** an approver calls the prepare-booking or approve-booking action
- **THEN** each answers 403 and nothing changes

#### Scenario: AC-F1-03 loan ops cannot approve a booking or accept an offer
- **WHEN** loan ops calls the approve-booking action or the accept-offer action
- **THEN** each answers 403 and nothing changes

#### Scenario: AC-F1-08 only a loan officer can create an application
- **WHEN** an approver, loan ops or the supervisor tries to create an application
- **THEN** the answer is 403 and no application is created

### Requirement: The Compliance and demo operator roles exist and are narrow
The system SHALL have two more seeded roles. Compliance (Diane Yu, A20) is read-only and sees only cases escalated to Compliance, with one addition: it may read the consent records list across cases (`GET /consent-records`, LND-CMP-001), which opens no case. The demo operator (A23) has no case access at all and may only read and change the simulator switches and, in demo mode, list booked loans and mark an installment of one missed (`GET /dev/booked-loans`, `POST /dev/booked-loans/{accountNumber}/missed-installments`, the same action as the switches). Every route not listed for them, except sign-in and `GET /auth/me`, SHALL answer 403 for both roles (Compliance reads escalated cases through the general case read routes and consent records through `GET /consent-records`), changing nothing (LND-PLT-001, LND-CMP-011, LND-IH-007, ADR-003 R1).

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

#### Scenario: AC-S10B-27 Compliance reads consent records but opens no other case
- **GIVEN** one application escalated to Compliance and one ordinary Referred application with a revoked consent
- **WHEN** Compliance reads the consent records and then opens the ordinary application and its consents
- **THEN** the consent records list both applications' consents and opening the ordinary application or its consents answers 403

#### Scenario: AC-S8B-11 only the demo operator uses the booked-loan routes
- **WHEN** a loan officer, approver, loan ops, supervisor, Compliance, credit risk, tenant admin or Collections calls either booked-loan route, or the demo operator calls one with demo mode off
- **THEN** each answers 403, a call with no token answers 401, and nothing changes

#### Scenario: AC-S8B-18 no role gains or loses an action
- **WHEN** the permission table is read
- **THEN** every role's action list equals what it was before S8b, except that the loan ops supervisor no longer holds the prepare-booking action (S15a, A-S15A-1)

