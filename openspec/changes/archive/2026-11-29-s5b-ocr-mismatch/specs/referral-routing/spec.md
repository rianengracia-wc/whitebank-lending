## MODIFIED Requirements

### Requirement: A thin-file applicant is referred
After the knockouts pass and the score is 600 or more, an application whose bureau file is thin SHALL be Referred even when the score and the amount would otherwise auto-approve. A score under 600 SHALL still decline (LND-DEC-006, Partial: thin file, amount above the limit and grey zone; related party is built in S3b and the income-mismatch trigger is raised after the decision from a proof of income, see income-verification).

#### Scenario: AC-F2-01 Joel is referred with score 612 and the thin-file trigger
- **GIVEN** Joel Reyes, whose simulated bureau file is thin, applies for PHP 200,000.00 over 36 months with all consents
- **WHEN** the application is submitted
- **THEN** it is Referred, the decision record shows score 612 and grade C, and the primary referral trigger is RF_THIN_FILE

#### Scenario: AC-F2-01 a thin file in the approve band is referred, not auto-approved
- **GIVEN** an applicant with a thin file, a score of 700 or more and an amount of PHP 100,000.00
- **WHEN** the application is submitted
- **THEN** it is Referred with RF_THIN_FILE and is not Auto-approved

#### Scenario: AC-F2-02 a thin file under score 600 still declines
- **GIVEN** an applicant with a thin file and a score under 600
- **WHEN** the application is submitted
- **THEN** it is Declined with SC_LOW_SCORE and is not Referred

### Requirement: Every referral names its triggers
A Referred application SHALL carry every referral trigger that applied, in priority order (bureau unavailable, KYC/AML unavailable, related party, thin file, then amount above the limit, then grey-zone score), and the first one SHALL be its primary trigger. Each trigger SHALL appear as a reason code with staff text (LND-DEC-007, LND-DEC-006). A trigger raised after the decision, RF_INCOME_MISMATCH from a proof of income that does not match the declared income (income-verification), SHALL be listed after the triggers the decision named and SHALL be the primary trigger only when the decision named none (the case was Auto-approved); it SHALL NOT be written into the immutable decision record.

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

#### Scenario: AC-S5B-05 the income-mismatch trigger follows the decision's triggers
- **GIVEN** Joel's application is Referred with RF_THIN_FILE and RF_AMOUNT_ABOVE_LIMIT and a proof of income with a mismatch is uploaded
- **WHEN** a loan officer reads the decision
- **THEN** the stored reason codes are unchanged, the raised triggers list RF_INCOME_MISMATCH with its staff text after them, and RF_THIN_FILE is still primary

#### Scenario: AC-S5B-04 the trigger is primary when the decision named none
- **GIVEN** Maria's Auto-approved case is referred by an income mismatch
- **WHEN** a loan officer reads the decision
- **THEN** the stored reason codes name no referral trigger and RF_INCOME_MISMATCH is the primary trigger

### Requirement: Referred cases appear in the loan officer's queue only
A Referred application SHALL be listed in the loan officer's referral queue with its primary trigger, amount, tenor and time since referral, and SHALL NOT be listed for an approver or for loan ops (LND-WF-002, Partial: role queues only, no assignment rules). A case referred by an income mismatch is listed with RF_INCOME_MISMATCH as its trigger, and its time since referral counts from the history entry that referred it.

#### Scenario: AC-F2-04 the officer's queue lists the referred case
- **GIVEN** Joel's application is Referred
- **WHEN** a loan officer opens the referral queue
- **THEN** Joel's case is listed with RF_THIN_FILE, PHP 200,000.00 and 36 months

#### Scenario: AC-F2-04 approver and loan ops queues do not list it
- **GIVEN** Joel's application is Referred
- **WHEN** an approver and a loan ops user each list their cases
- **THEN** neither list contains Joel's case

#### Scenario: AC-S5B-04 the queue lists a case referred by an income mismatch
- **GIVEN** Maria's Auto-approved case was referred by an income mismatch
- **WHEN** a loan officer opens the referral queue, and an approver and loan ops list their cases
- **THEN** the officer's queue lists it with RF_INCOME_MISMATCH and the time since the referral, and the other two lists do not contain it
