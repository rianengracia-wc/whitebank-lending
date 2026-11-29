## ADDED Requirements

### Requirement: Money must be a decimal string with at most two decimals
Every money field on a request (the application amount, a recommended or counter-offer amount) SHALL be a decimal string such as "150000.00" or "150000" with at most two decimals. A JSON number, a string that is not decimal, a string with more than two decimals and a negative or zero amount SHALL be rejected with a field-level problem JSON error (RFC 9457) and no record SHALL be created or changed (LND-PC-002, ADR-001 R1).

#### Scenario: AC-S3-25 a JSON number is rejected
- **WHEN** a loan officer submits an application with the amount 150000 as a JSON number
- **THEN** the answer is 422 with the field "amount" in the error list, and no application exists

#### Scenario: AC-S3-25 a non-decimal string is rejected
- **WHEN** an application is submitted with the amount "150,000.00", "1e5", "abc" or "0x10"
- **THEN** each answers 422 with the field "amount" and no application is created

#### Scenario: AC-S3-25 more than two decimals is rejected
- **WHEN** an application is submitted with the amount "150000.001"
- **THEN** the answer is 422 with the field "amount" and no application is created

#### Scenario: AC-S3-25 a recommendation amount is checked the same way
- **WHEN** a loan officer records a counter-offer with the amount 120000 as a number or "120000.555"
- **THEN** each answers 422 with the field "amount" and no recommendation is stored

#### Scenario: AC-S3-25 the error follows the problem JSON format
- **WHEN** any of the requests above is rejected
- **THEN** the body has the media type application/problem+json with type, title, status, detail and an errors list naming the field

### Requirement: An unknown applicant or application is not found
An application for an applicant that does not exist, and any request for an application id that does not exist or is not a valid id, SHALL be answered with 404 or a field-level 422 error, and nothing SHALL be created (LND-INT-002).

#### Scenario: AC-S3-28 an unknown applicant is rejected
- **WHEN** a loan officer submits an application with a well-formed applicant id that does not exist
- **THEN** the answer is 422 with the field "applicantId" or 404, and no application, consent or history row is created

#### Scenario: AC-S3-28 an unknown application id is not found
- **WHEN** any signed-in role reads, or a role allowed to act acts on, an application id that does not exist
- **THEN** the answer is 404 and nothing is created or changed

#### Scenario: AC-S3-28 a malformed application id is not found
- **WHEN** a case is opened with the id "not-an-id"
- **THEN** the answer is 404 with a readable message and not 500
