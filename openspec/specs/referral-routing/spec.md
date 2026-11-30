# referral-routing Specification

## Purpose
TBD - created by archiving change s2-f2-joel. Update Purpose after archive.
## Requirements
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

### Requirement: A referral stores a decision record
Referring an application SHALL store one immutable decision record with the same content as an auto-approval (inputs, rule results, score, grade, band, reason codes and the rule-set version), except that a referral for an unavailable bureau has no score, grade or band and marks the bureau as not consulted and SHALL append a history entry (LND-NFR-011).

#### Scenario: AC-F2-05 the referral decision record is stored and replayable
- **GIVEN** Joel's application is Referred
- **WHEN** its decision is read and replayed
- **THEN** the record holds the inputs, rule results, score 612 and reason codes, and the replay returns the same outcome and triggers

#### Scenario: AC-S3-04 an outage referral stores a record without a score
- **GIVEN** an application Referred while the bureau was unavailable
- **WHEN** its decision is read
- **THEN** the record holds the inputs, rule results and reason codes, marks the bureau as not consulted, and has no score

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

### Requirement: A bureau failure refers the application
When the bureau is unavailable (outage, timeout after the bounded retry, or a malformed reply), the application SHALL become Referred, not Declined, with the primary trigger RF_BUREAU_UNAVAILABLE ("bureau unavailable"). No score, grade or band SHALL be computed, and the request SHALL NOT fail with a server error (LND-IH-003, LND-DEC-006; mandatory by the Mechanics 6.1).

#### Scenario: AC-S3-01 Maria's application is referred when the bureau is down
- **GIVEN** the bureau switch is set to outage
- **WHEN** a loan officer submits Maria's application for PHP 150,000.00
- **THEN** the answer is 201, the status is Referred, the primary trigger is RF_BUREAU_UNAVAILABLE, and the decision has no score, grade or band

#### Scenario: AC-S3-06 a malformed bureau reply refers and returns no 500
- **GIVEN** the bureau switch is set to malformed
- **WHEN** a loan officer submits Maria's application
- **THEN** the answer is 201 and the status is Referred with RF_BUREAU_UNAVAILABLE

#### Scenario: AC-S3-05 a bureau that keeps timing out refers after the bound
- **GIVEN** the bureau switch is set to timeout
- **WHEN** a loan officer submits Maria's application
- **THEN** the status is Referred with RF_BUREAU_UNAVAILABLE and the case history shows 3 attempts

#### Scenario: AC-S3-07 a transient outage does not change the decision
- **GIVEN** the bureau switch is set to outage for 2 calls
- **WHEN** a loan officer submits Maria's application
- **THEN** the status is Auto-approved with score 742, exactly as with no outage

### Requirement: The unavailable triggers rank before the policy triggers
RF_BUREAU_UNAVAILABLE and RF_KYC_UNAVAILABLE SHALL rank first among the referral triggers, in that order. They are system codes owned by the code, not part of the rule set; the rule-set triggers of credit-decisioning keep their own order after them. Triggers that need no bureau data (amount above the limit) SHALL still be listed; triggers that need bureau data (thin file, grey zone) SHALL NOT be evaluated. A knockout that can be decided from the data that is available SHALL still decline (LND-DEC-006).

#### Scenario: AC-S3-01 the amount trigger is listed beside the outage
- **GIVEN** the bureau switch is set to outage
- **WHEN** an application for PHP 200,000.00 from a full-file applicant is submitted
- **THEN** it is Referred with RF_BUREAU_UNAVAILABLE as the primary trigger followed by RF_AMOUNT_ABOVE_LIMIT, and no thin-file or grey-zone trigger

#### Scenario: AC-S3-01 a knockout that needs no bureau data still declines
- **GIVEN** the bureau switch is set to outage
- **WHEN** an application from an applicant aged 19 is submitted
- **THEN** it is Declined with KO_AGE and not Referred

### Requirement: An outage referral appears in the loan officer queue only
An application Referred because of an outage SHALL be listed in the loan officer's referral queue like any referral, showing its primary trigger, and SHALL NOT be listed for an approver or for loan ops (LND-WF-002).

#### Scenario: AC-S3-08 the officer's queue lists the outage referral
- **GIVEN** Maria's application is Referred with RF_BUREAU_UNAVAILABLE
- **WHEN** a loan officer opens the referral queue
- **THEN** the case is listed with its primary trigger "bureau unavailable"

#### Scenario: AC-S3-08 an approver and loan ops cannot see the outage referral
- **GIVEN** Maria's application is Referred with RF_BUREAU_UNAVAILABLE and has no recommendation
- **WHEN** an approver opens the approval queue and loan ops lists applications
- **THEN** the case is in neither list, and opening it answers 403 for each

### Requirement: A KYC/AML failure refers the application
When the simulated KYC/AML service is unavailable (outage, timeout after the bounded retry, or a malformed reply), the application SHALL become Referred with the primary trigger RF_KYC_UNAVAILABLE, never Auto-approved, because the sanctions check could not be made (LND-IH-003, LND-CMP-005).

#### Scenario: AC-S3-09 Maria is referred when KYC/AML is down
- **GIVEN** the KYC/AML switch is set to outage
- **WHEN** a loan officer submits Maria's application
- **THEN** the status is Referred, the primary trigger is RF_KYC_UNAVAILABLE, and it is not Auto-approved

#### Scenario: AC-S3-09 a low score still declines when KYC/AML is down
- **GIVEN** the KYC/AML switch is set to outage and an applicant whose score is under 600
- **WHEN** the application is submitted
- **THEN** it is Declined with SC_LOW_SCORE and not Referred, because the unavailable service can only stop an approval

#### Scenario: AC-S3-09 both services down lists both triggers
- **GIVEN** the bureau and the KYC/AML switches are both set to outage
- **WHEN** a loan officer submits Maria's application
- **THEN** the status is Referred, the primary trigger is RF_BUREAU_UNAVAILABLE and RF_KYC_UNAVAILABLE is listed second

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

