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
