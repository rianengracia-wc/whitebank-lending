# application-intake Specification

## Purpose
Lets a loan officer capture a loan application for a seeded applicant, checks it against the product limits and the required consents, and keeps it exactly as entered so it can be read back after a refresh.

## Requirements

### Requirement: A loan officer captures an application
The API SHALL let a loan officer create an application for a seeded applicant against the seeded personal loan product with an amount, a tenor in months and the consents. The application is saved at once with a history entry "Submitted", is decided in the same request, and can be read back unchanged (LND-INT-005, Partial: no walk-in customers).

#### Scenario: AC-F1-04 create an application for Maria
- **GIVEN** a loan officer is signed in
- **WHEN** they create an application for Maria Santos, personal loan, amount "150000.00", 24 months, with all three consents
- **THEN** the answer is 201 with an application id, the amount "150000.00", the tenor 24 and the decided status, and its history begins with Submitted

#### Scenario: AC-F1-04 the application survives a refresh
- **GIVEN** an application was created
- **WHEN** it is read again in a new session
- **THEN** the data and status are the same as when it was created

#### Scenario: AC-F1-04 the application appears in the list
- **WHEN** a loan officer lists applications
- **THEN** the new application is in the list with its applicant, amount and status

### Requirement: Applicant and product details come from the system
The API SHALL list the seeded applicants and products so a form can offer them, read the applicant's details from the simulated core through its port, and ignore or reject any income, age or name supplied by the caller (LND-INT-002, Partial).

#### Scenario: AC-F1-04 seeded applicants and products can be listed
- **WHEN** a loan officer asks for the applicants and the products
- **THEN** Maria Santos and the personal loan product are returned with their ids

#### Scenario: AC-F1-04 caller-supplied applicant details are not trusted
- **WHEN** a loan officer submits an application that also carries an income or age for the applicant
- **THEN** the decision uses the details held by the simulated core, not the submitted ones

### Requirement: Amount and tenor stay within the product limits
The API SHALL reject an amount below 20,000.00 or above 500,000.00 and a tenor below 6 or above 60 months, with a field-level error and no record created. The limits are inclusive, and an amount must be a decimal string with at most two decimals (LND-PC-002, Partial: one flat rate).

#### Scenario: AC-F1-05 an amount below the limit is rejected
- **WHEN** a loan officer submits an amount of "19999.99"
- **THEN** the answer is 422 with an error on the amount field and no application exists

#### Scenario: AC-F1-05 an amount above the limit is rejected
- **WHEN** a loan officer submits an amount of "500000.01"
- **THEN** the answer is 422 with an error on the amount field and no application exists

#### Scenario: AC-F1-06 a tenor outside the limit is rejected
- **WHEN** a loan officer submits a tenor of 5 months, and then of 61 months
- **THEN** each answers 422 with an error on the tenor field and no application exists

#### Scenario: AC-F1-05 the limits themselves are accepted
- **WHEN** a loan officer submits amounts of "20000.00" and "500000.00" and tenors of 6 and 60 months
- **THEN** each is accepted and decided

#### Scenario: AC-F1-24 an amount sent as a number or with extra decimals is rejected
- **WHEN** a loan officer submits the amount as a JSON number, or as "1000.005"
- **THEN** the answer is 422 with an error on the amount field and no application exists

### Requirement: Incomplete applications and missing consents are rejected
The API SHALL reject an application that lacks a required field or any of the three consents (credit check, data processing, terms), and SHALL store each consent with its timestamp, terms version and channel (LND-INT-006).

#### Scenario: AC-F1-07 a missing required field is rejected
- **WHEN** a loan officer submits an application without an applicant
- **THEN** the answer is 422 with an error on that field and no application exists

#### Scenario: AC-F1-07 a missing credit check consent is rejected
- **WHEN** a loan officer submits an application with the data processing and terms consents but no credit check consent
- **THEN** the answer is 422 naming the missing consent and no application exists

#### Scenario: AC-F1-07 a missing data processing consent is rejected
- **WHEN** a loan officer submits an application without the data processing consent
- **THEN** the answer is 422 naming the missing consent and no application exists

#### Scenario: AC-F1-07 a missing terms consent is rejected
- **WHEN** a loan officer submits an application without the terms consent
- **THEN** the answer is 422 naming the missing consent and no application exists

#### Scenario: AC-F1-07 consents are stored with their details
- **WHEN** an application is created with all three consents
- **THEN** each consent is stored with its timestamp, the terms version and the channel

### Requirement: A duplicate open application is rejected
The API SHALL reject an application when the same applicant already has an open application for the same product, where open means not Declined and not Booked (LND-INT-007).

#### Scenario: AC-F1-09 a second open application is rejected
- **GIVEN** Maria has an application that is not Declined or Booked
- **WHEN** a loan officer creates another for her for the same product
- **THEN** the answer is 409 and no second application exists

#### Scenario: AC-F1-09 a new application is allowed once the previous one is closed
- **GIVEN** Maria's previous application is Booked
- **WHEN** a loan officer creates a new one
- **THEN** it is accepted

### Requirement: The rule-set version in force is pinned to the application
Each application SHALL store the rule-set version in force when it is created and SHALL keep it when a newer version is added later (LND-PC-006).

#### Scenario: AC-F1-10 the application stores the version in force
- **WHEN** an application is created while rule set v1 is in force
- **THEN** the application shows rule-set version v1

#### Scenario: AC-F1-10 a newer version does not change an existing application
- **GIVEN** an application pinned to v1
- **WHEN** a rule set v2 is added
- **THEN** the application still shows v1, and a new application is pinned to v2
