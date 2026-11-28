## ADDED Requirements

### Requirement: A thin-file persona is available for the referral flow
The simulated bureau SHALL return a thin file for Joel Reyes, deterministically, with a clean KYC and AML result, so the referral flow is repeatable. The result SHALL be labelled simulated and its raw response stored with the check result like any other (LND-IH-007).

#### Scenario: AC-F2-01 Joel's bureau answer is thin and repeatable
- **WHEN** the simulated bureau is asked about Joel twice
- **THEN** both answers have a thin file and identical content, labelled simulated, and the stored check result holds the raw response
