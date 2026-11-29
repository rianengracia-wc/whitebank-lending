# external-ports Specification

## Purpose
Defines how the lending system reaches the credit bureau, KYC/AML, core banking and disbursement systems: only through ports with deterministic simulated adapters, always labelled simulated. This is a new capability.
## Requirements
### Requirement: External systems are reached only through ports
Feature modules SHALL reach the credit bureau, KYC/AML, core banking and disbursement systems only through their ports: bureau pull, KYC/AML screen, core customer lookup and loan account creation, and disbursement (LND-IH-001).

#### Scenario: AC-F1-12 decisioning reads bureau and customer data through ports
- **GIVEN** Maria's application is being decided
- **WHEN** the system needs her bureau file, sanctions flag and income
- **THEN** it obtains them from the bureau, KYC/AML and core ports and from no other source

#### Scenario: AC-F1-12 bureau result carries the decision inputs
- **GIVEN** Maria's applicant id
- **WHEN** the bureau port is called
- **THEN** it returns the file type, monthly obligations, existing default flag, delinquencies in the last 12 months, years of credit history and the raw response

#### Scenario: AC-F1-12 KYC/AML and core results carry the decision inputs
- **GIVEN** Maria's applicant id
- **WHEN** the KYC/AML and core ports are called
- **THEN** KYC/AML returns the kyc result, sanctions hit flag, fraud level and raw response, and the core returns name, date of birth, monthly income and years of employment

### Requirement: Core and disbursement calls are idempotent on a key
The core port's loan account creation and the disbursement port SHALL accept an idempotency key, and a repeated call with the same key SHALL return the original result instead of acting twice (LND-IH-001 and ADR-004 R5; loan-booking specifies the booking behavior).

#### Scenario: AC-F1-26 repeated disbursement returns the same result
- **GIVEN** a disbursement made with idempotency key K
- **WHEN** the disbursement port is called again with key K
- **THEN** it returns the same disbursement id and status and no second disbursement exists

#### Scenario: AC-F1-26 repeated account creation returns the same account
- **GIVEN** a loan account created with idempotency key K
- **WHEN** the core port creates an account again with key K
- **THEN** it returns the same account number and schedule

### Requirement: Simulated adapters are deterministic per persona
Each simulated adapter SHALL return the same result for the same applicant id every time, driven by seeded personas: Maria Santos and test personas for age 19, an existing default, debt-to-income 50% and a sanctions hit (LND-IH-007).

#### Scenario: AC-F1-12 Maria's data is stable
- **GIVEN** Maria's applicant id
- **WHEN** the adapters are called twice
- **THEN** both calls return identical results, including age 36, monthly income 90,000.00 and monthly obligations 16,200.00

#### Scenario: AC-F1-11 test personas trigger their knockout
- **GIVEN** the personas for age 19, existing default, debt-to-income 50% and sanctions hit
- **WHEN** each persona's application is decided
- **THEN** each is declined by its matching knockout: KO_AGE, KO_DEFAULT, KO_DTI and KO_SANCTIONS

#### Scenario: AC-F1-11 each persona hits only its own knockout
- **GIVEN** a test persona
- **WHEN** its application is decided
- **THEN** only the intended knockout fails and every other knockout passes

### Requirement: Simulated results are labelled simulated
Every port result SHALL carry the flag simulated true, and every result shown in the UI, the decision record and the case history, or built from one, SHALL be labelled simulated (LND-IH-008).

#### Scenario: AC-F1-15 port result carries the flag
- **GIVEN** any call to the bureau, KYC/AML, core or disbursement port
- **WHEN** the result is returned
- **THEN** it includes simulated true

#### Scenario: AC-F1-15 decision record is labelled
- **GIVEN** a decision built from port results
- **WHEN** staff read the decision record
- **THEN** it is labelled simulated

#### Scenario: AC-F1-15 UI and case history are labelled
- **GIVEN** a case showing bureau data, a decision or a booking result
- **WHEN** staff open the case view and its history
- **THEN** each such result is labelled simulated

### Requirement: Raw simulated responses are stored with the check result
The raw simulated response of each bureau and KYC/AML check SHALL be stored with the check result and SHALL NOT be changed afterward (LND-IH-004).

#### Scenario: AC-F1-15 raw response is stored
- **GIVEN** Maria's application has been decided
- **WHEN** staff read the stored bureau and KYC/AML check results
- **THEN** each includes the raw simulated response as returned by the port

#### Scenario: AC-F1-15 raw response is not rewritten
- **GIVEN** a stored check result
- **WHEN** the decision is replayed
- **THEN** the stored raw response is unchanged

### Requirement: A thin-file persona is available for the referral flow
The simulated bureau SHALL return a thin file for Joel Reyes, deterministically, with a clean KYC and AML result, so the referral flow is repeatable. The result SHALL be labelled simulated and its raw response stored with the check result like any other (LND-IH-007).

#### Scenario: AC-F2-01 Joel's bureau answer is thin and repeatable
- **WHEN** the simulated bureau is asked about Joel twice
- **THEN** both answers have a thin file and identical content, labelled simulated, and the stored check result holds the raw response

