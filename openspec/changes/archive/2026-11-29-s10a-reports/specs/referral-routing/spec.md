## MODIFIED Requirements

### Requirement: Every referral names its triggers
A Referred application SHALL carry every referral trigger that applied, in priority order (bureau unavailable, KYC/AML unavailable, related party, thin file, then amount above the limit, then grey-zone score), and the first one SHALL be its primary trigger. Each trigger SHALL appear as a reason code with staff text (LND-DEC-007, LND-DEC-006).

#### Scenario: AC-F2-03 Joel's case lists both triggers with a primary
- **GIVEN** Joel's application is Referred (thin file and PHP 200,000.00 above the automatic limit of PHP 150,000.00)
- **WHEN** a loan officer reads its decision
- **THEN** the reason codes list RF_THIN_FILE and RF_AMOUNT_ABOVE_LIMIT, the primary trigger is RF_THIN_FILE, and each has staff text

#### Scenario: AC-F2-02 the grey-zone band and an amount above the limit also refer
- **GIVEN** an applicant with a full file and a score of 650, and another in the approve band requesting PHP 150,000.01
- **WHEN** each application is submitted
- **THEN** both are Referred, the first with RF_GREY_ZONE and the second with RF_AMOUNT_ABOVE_LIMIT as the primary trigger

#### Scenario: AC-S3-01 the unavailable triggers come first
- **GIVEN** a referral with RF_BUREAU_UNAVAILABLE and RF_AMOUNT_ABOVE_LIMIT
- **WHEN** a loan officer reads its decision
- **THEN** RF_BUREAU_UNAVAILABLE is the primary trigger and RF_AMOUNT_ABOVE_LIMIT follows

#### Scenario: AC-CMP-03 the related-party trigger ranks before thin file
- **GIVEN** a related-party applicant with a thin file requesting PHP 200,000.00
- **WHEN** a loan officer reads the referral's decision
- **THEN** the reason codes list RF_RELATED_PARTY, RF_THIN_FILE and RF_AMOUNT_ABOVE_LIMIT in that order, and the primary trigger is RF_RELATED_PARTY

## ADDED Requirements

### Requirement: A related-party referral is worked in the existing referral flow
A case Referred with RF_RELATED_PARTY SHALL be listed in the loan officer's referral queue like any referral, and SHALL be recommended, approved within the approver's authority limit and booked with the same roles, maker-checker and checks as any other referral, with no extra step (LND-CMP-006, LND-WF-002).

#### Scenario: AC-CMP-04 the officer's queue lists the related-party case
- **GIVEN** a related-party application is Referred
- **WHEN** a loan officer opens the referral queue, and an approver and loan ops list their cases
- **THEN** the officer's queue lists it with RF_RELATED_PARTY, and neither the approver's nor loan ops' list does

#### Scenario: AC-CMP-04 the case goes through recommendation and approval as any referral
- **GIVEN** a related-party application is Referred
- **WHEN** the loan officer recommends and the approver approves within her limit
- **THEN** the same checks, history entries and statuses apply as for Joel's case
