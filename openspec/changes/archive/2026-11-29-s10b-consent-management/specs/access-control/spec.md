## MODIFIED Requirements

### Requirement: The Compliance and demo operator roles exist and are narrow
The system SHALL have two more seeded roles. Compliance (Diane Yu, A20) is read-only and sees only cases escalated to Compliance, with one addition: it may read the consent records list across cases (`GET /consent-records`, LND-CMP-001), which opens no case. The demo operator (A23) has no case access at all and may only read and change the simulator switches. Every route not listed for them, except sign-in and `GET /auth/me`, SHALL answer 403 for both roles (Compliance reads escalated cases through the general case read routes and consent records through `GET /consent-records`), changing nothing (LND-PLT-001, LND-CMP-011, ADR-003 R1).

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

## ADDED Requirements

### Requirement: The consent routes are guarded and listed
The consent routes (`GET /applications/{id}/consents`, `POST /applications/{id}/consents/{type}/grant`, `POST /applications/{id}/consents/{type}/revoke`, `GET /consent-records`) SHALL each need a valid token and a role, and the exact route list test SHALL include them, so that no route is open by accident (ADR-003 R1).

#### Scenario: AC-S10B-27 a consent route without a token is 401
- **WHEN** each consent route is called without a token
- **THEN** each answers 401

#### Scenario: AC-S10B-27 the route list test knows the consent routes
- **WHEN** the route list test runs
- **THEN** it lists the four consent routes, and no route is open except health and sign-in
