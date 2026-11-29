## MODIFIED Requirements

### Requirement: A duplicate open application is rejected
The API SHALL reject an application when the same applicant already has an open application for the same product, where open means not Declined, not Booked, not Withdrawn, not Cancelled and not Expired (LND-INT-007, LND-WF-012).

#### Scenario: AC-F1-09 a second open application is rejected
- **GIVEN** Maria has an application that is not Declined, Booked, Withdrawn, Cancelled or Expired
- **WHEN** a loan officer creates another for her for the same product
- **THEN** the answer is 409 and no second application exists

#### Scenario: AC-F1-09 a new application is allowed once the previous one is closed
- **GIVEN** Maria's previous application is Booked
- **WHEN** a loan officer creates a new one
- **THEN** it is accepted

#### Scenario: AC-S2B-11 a new application is allowed after a withdrawal, cancellation or expiry
- **GIVEN** Maria's previous application is Withdrawn, Cancelled or Expired
- **WHEN** a loan officer creates a new one for the same product
- **THEN** it is accepted
