# access-control Specification

## Purpose
Lets seeded staff sign in with demo credentials, keeps every route closed unless it is explicitly open, and allows each action only to the roles that may perform it, enforced on the server and never by the screen.
## Requirements
### Requirement: Staff sign in with demo credentials
The API SHALL let a seeded user sign in with a username and password and answer with a signed token that expires, and the user's role. Passwords are stored hashed and SHALL NOT appear in any response or log line (LND-PLT-001, Partial: no single sign-on or multi-factor).

#### Scenario: AC-F1-01 each seeded role can sign in
- **GIVEN** the seeded users Paolo Tan (loan officer), Rina Aquino (approver), Marco Bautista (loan ops) and Ella Reyes (loan ops supervisor)
- **WHEN** each signs in with the correct demo password
- **THEN** each receives a token and their own role, and a call for the current user with that token returns the same user and role

#### Scenario: AC-F1-01 a wrong password is refused
- **WHEN** a user signs in with a wrong password
- **THEN** the answer is 401 with no token, and the message does not say whether the username or the password was wrong

#### Scenario: AC-F1-01 an unknown user is refused the same way
- **WHEN** someone signs in with a username that does not exist
- **THEN** the answer is the same 401 as for a wrong password

#### Scenario: AC-F1-31 passwords and tokens stay out of responses and logs
- **WHEN** a user signs in and then calls any endpoint with the token
- **THEN** no response body contains a password or password hash, and no log line contains a password or a token

### Requirement: Every route is closed unless it is explicitly open
Every API route SHALL require a valid, unexpired token, except sign-in and `GET /health`. A route that has not been explicitly marked open SHALL be closed (LND-NFR-009, ADR-003 R1).

#### Scenario: AC-F1-02 a missing token is refused
- **WHEN** a client calls a protected route without a token
- **THEN** the answer is 401 and nothing changes

#### Scenario: AC-F1-02 an invalid, tampered or expired token is refused
- **WHEN** a client calls a protected route with a token that is malformed, altered or past its expiry
- **THEN** the answer is 401 and nothing changes

#### Scenario: AC-F1-02 only sign-in and the health probe are open
- **WHEN** a client with no token calls `GET /health` and the sign-in route
- **THEN** neither answers 401 or 403

#### Scenario: AC-F1-02 a route added without being marked open is closed
- **GIVEN** a route that nobody marked as open
- **WHEN** a client calls it without a token
- **THEN** the answer is 401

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

### Requirement: Case visibility follows the role
Loan officers SHALL see every application. Approvers SHALL see only applications that have a recommendation. Loan ops and the supervisor SHALL see only applications that have reached Offer accepted or later and are not Withdrawn, Cancelled or Expired. Compliance SHALL see only applications escalated to Compliance, and the demo operator and the Collections role SHALL see none. The approver SHALL keep read access to a Withdrawn, Cancelled or Expired case that has a recommendation. Opening any other application SHALL answer 403 (LND-WF-002, Partial: role queues only; no assignment rules).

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

#### Scenario: AC-S8A-19 the Collections role sees no application
- **WHEN** the Collections user lists or opens an application
- **THEN** the answer is 403

#### Scenario: AC-S2B-10 loan ops lose sight of a closed case
- **GIVEN** an Offer accepted application that a loan officer then withdraws
- **WHEN** loan ops lists applications and opens that one
- **THEN** it is not listed and opening it answers 403, while the loan officer still finds it and an approver who recommended it can still read it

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

### Requirement: Every route stays closed, with the new routes guarded
The routes added in S3 (`GET /queues/booking-failed`, `POST /applications/{id}/booking/retry`, `GET /queues/compliance`, `GET /applications/{id}/compliance`, `GET /dev/simulators`, `PUT /dev/simulators/{name}`) SHALL each need a valid token and a role, and the exact route list SHALL be asserted by a test (ADR-003 R1).

#### Scenario: AC-S3-21 a new route without a token is 401
- **WHEN** each new route is called without a token
- **THEN** each answers 401

#### Scenario: AC-S3-21 the route list test knows every new route
- **WHEN** the route list test runs
- **THEN** it lists the six new routes with their roles, and no route is open except health and sign-in

### Requirement: The credit risk manager and tenant administrator roles exist and are narrow
The system SHALL have two more seeded roles, credit risk manager (Celia Ortiz) and tenant administrator (Leo Santiago), A-S9a-1. They SHALL be the only roles with the `manage_rulesets` action and the only users of the rule-set routes. They SHALL have no case, queue, booking or approval access: every route not listed for them, except sign-in and `GET /auth/me`, SHALL answer 403, changing nothing. The route list test SHALL list the ten rule-set routes with their roles (LND-PLT-001, LND-WF-005, ADR-003 R1).

#### Scenario: AC-S9A-16 the new roles cannot act on a case
- **WHEN** the credit risk manager or the tenant administrator lists applications, opens a case, recommends, approves, or prepares a booking
- **THEN** each answers 403 and nothing changes

#### Scenario: AC-S9A-16 the new roles sign in and land on a role home
- **WHEN** Celia and Leo sign in
- **THEN** each receives a token and a role of credit_risk_manager or tenant_admin, and `GET /auth/me` returns that role

#### Scenario: AC-S9A-16 the route list test knows every rule-set route
- **WHEN** the route list test runs
- **THEN** it lists the ten rule-set routes with their roles, and no route is open except health and sign-in

### Requirement: The consent routes are guarded and listed
The consent routes (`GET /applications/{id}/consents`, `POST /applications/{id}/consents/{type}/grant`, `POST /applications/{id}/consents/{type}/revoke`, `GET /consent-records`) SHALL each need a valid token and a role, and the exact route list test SHALL include them, so that no route is open by accident (ADR-003 R1).

#### Scenario: AC-S10B-27 a consent route without a token is 401
- **WHEN** each consent route is called without a token
- **THEN** each answers 401

#### Scenario: AC-S10B-27 the route list test knows the consent routes
- **WHEN** the route list test runs
- **THEN** it lists the four consent routes, and no route is open except health and sign-in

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

### Requirement: The console proxy forwards the two simulator routes and nothing near them
The staff console's proxy SHALL forward `GET dev/simulators` and `PUT dev/simulators/<name>` to the API, and SHALL refuse every other method and path under `dev/simulators` (a GET with a name, a PUT without one or with a further segment, POST, DELETE) with 404 or 405 without reaching the API. The API keeps the decision: only the demo operator and only in demo mode (ADR-003 R1, A40, A23).

#### Scenario: AC-S12A-08 the two routes pass
- **WHEN** the proxy receives `GET dev/simulators` and `PUT dev/simulators/core`
- **THEN** both reach the API with the session's token and the answer passes through unchanged

#### Scenario: AC-S12A-08 a cross-site change is refused
- **WHEN** the proxy receives `PUT dev/simulators/core` with an `Origin` that is not its own
- **THEN** it answers 403 and the API is not called

#### Scenario: AC-S12A-08 near misses are refused at the proxy
- **WHEN** the proxy receives `GET dev/simulators/core`, `PUT dev/simulators`, `PUT dev/simulators/core/x`, `POST dev/simulators/core` or `DELETE dev/simulators/core`
- **THEN** each is answered 404 or 405 and the API is not called

