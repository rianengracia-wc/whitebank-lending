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
The API SHALL check the caller's role on every action and answer 403, changing nothing, when the role is not allowed. A loan officer creates applications and accepts offers; loan ops and the supervisor prepare bookings; only the supervisor approves a booking (LND-CMP-011, ADR-003).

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
Loan officers SHALL see every application. Approvers SHALL see only applications that have a recommendation. Loan ops and the supervisor SHALL see only applications that have reached Offer accepted or later. Opening any other application SHALL answer 403 (LND-WF-002, Partial: role queues only; no assignment rules).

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

