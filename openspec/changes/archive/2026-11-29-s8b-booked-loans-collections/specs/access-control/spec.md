## MODIFIED Requirements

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
- **THEN** every role's action list equals what it was before this change

## ADDED Requirements

### Requirement: The demo operator marks an installment of a booked loan missed
In demo mode the demo operator SHALL be able to list booked loans and to mark installment n of a booked loan missed with a days-past-due value (integer 1 to 365, default 1); the due date SHALL be the tenant's today minus that value and the amount the core schedule's instalment. The answer SHALL carry `simulated: true`. An unknown account SHALL answer 404; an installment that is not an integer from 1 to the loan's tenor or a days-past-due value outside 1 to 365 SHALL answer 422 with a field-level error; marking the same installment again SHALL answer 409 `INSTALLMENT_ALREADY_MISSED`; every refusal SHALL store nothing. Two simultaneous marks of the same installment SHALL give one 201 and one 409. A mark SHALL NOT be editable, deletable or undoable, and SHALL NOT change any application, history, booking request, schedule row or loan account of F1, F2 or F6 (LND-IH-007, ES-1, ES-3, ES-4).

#### Scenario: AC-S8B-10 the demo operator marks an installment missed
- **GIVEN** demo mode on and Maria's booked loan
- **WHEN** the demo operator marks installment 1 missed with 35 days past due
- **THEN** the answer is 201 with `simulated: true`, the due date 35 days before tenant today and the schedule's instalment as the amount, and the F1 application, its history, the booking request, the loan account and the schedule rows are unchanged

#### Scenario: AC-S8B-12 invalid input and duplicates store nothing
- **WHEN** the demo operator sends installment 0, 1.5, tenor plus 1 or text, days past due 0, 366 or 1.5, an unknown account, or the same installment twice
- **THEN** the answers are 422 with field errors, 404 and 409 `INSTALLMENT_ALREADY_MISSED`, and no row is stored by any refused call

#### Scenario: AC-S8B-13 two marks at once
- **WHEN** two requests mark the same installment at the same moment
- **THEN** one answers 201, the other 409, and one row exists

#### Scenario: AC-S8B-14 a mark cannot be changed
- **WHEN** a route or a direct database statement tries to update or delete a stored mark
- **THEN** no route exists for it and the database refuses the statement

#### Scenario: AC-S8B-15 everything says simulated
- **WHEN** the demo operator reads the booked-loan list, marks an installment, and Jun reads the resulting case and its history
- **THEN** every response and every history entry carries the simulated label

### Requirement: The booked-loan demo routes are closed and guarded
The two demo routes SHALL each need a valid token and the demo operator role, and the exact route list SHALL be asserted by a test with them added (ADR-003 R1).

#### Scenario: AC-S8B-11 the route list test knows the two routes
- **WHEN** the route list test runs
- **THEN** it lists `GET /dev/booked-loans` and `POST /dev/booked-loans/{accountNumber}/missed-installments` with the demo operator role, and no route is open except health and sign-in
