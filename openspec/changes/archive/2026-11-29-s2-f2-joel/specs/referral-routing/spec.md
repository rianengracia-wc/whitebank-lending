## Purpose
Sends an application the rules should not decide alone to a person, says why it was sent, and puts it in the loan officer's queue. A thin credit file is referred, never auto-approved and never declined only for being thin.

## ADDED Requirements

### Requirement: A thin-file applicant is referred
After the knockouts pass and the score is 600 or more, an application whose bureau file is thin SHALL be Referred even when the score and the amount would otherwise auto-approve. A score under 600 SHALL still decline (LND-DEC-006, Partial: thin file, amount above the limit and grey zone; income mismatch and related party are post-MVP).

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
A Referred application SHALL carry every referral trigger that applied, in priority order (thin file, then amount above the limit, then grey-zone score), and the first one SHALL be its primary trigger. Each trigger SHALL appear as a reason code with staff text (LND-DEC-007, LND-DEC-006).

#### Scenario: AC-F2-03 Joel's case lists both triggers with a primary
- **GIVEN** Joel's application is Referred (thin file and PHP 200,000.00 above the automatic limit of PHP 150,000.00)
- **WHEN** a loan officer reads its decision
- **THEN** the reason codes list RF_THIN_FILE and RF_AMOUNT_ABOVE_LIMIT, the primary trigger is RF_THIN_FILE, and each has staff text

#### Scenario: AC-F2-02 the grey-zone band and an amount above the limit also refer
- **GIVEN** an applicant with a full file and a score of 650, and another in the approve band requesting PHP 150,000.01
- **WHEN** each application is submitted
- **THEN** both are Referred, the first with RF_GREY_ZONE and the second with RF_AMOUNT_ABOVE_LIMIT as the primary trigger

### Requirement: A referral stores a decision record
Referring an application SHALL store one immutable decision record with the same content as an auto-approval (inputs, rule results, score, grade, band, reason codes and the rule-set version) and SHALL append a history entry (LND-NFR-011).

#### Scenario: AC-F2-05 the referral decision record is stored and replayable
- **GIVEN** Joel's application is Referred
- **WHEN** its decision is read and replayed
- **THEN** the record holds the inputs, rule results, score 612 and reason codes, and the replay returns the same outcome and triggers

### Requirement: Referred cases appear in the loan officer's queue only
A Referred application SHALL be listed in the loan officer's referral queue with its primary trigger, amount, tenor and time since referral, and SHALL NOT be listed for an approver or for loan ops (LND-WF-002, Partial: role queues only, no assignment rules).

#### Scenario: AC-F2-04 the officer's queue lists the referred case
- **GIVEN** Joel's application is Referred
- **WHEN** a loan officer opens the referral queue
- **THEN** Joel's case is listed with RF_THIN_FILE, PHP 200,000.00 and 36 months

#### Scenario: AC-F2-04 approver and loan ops queues do not list it
- **GIVEN** Joel's application is Referred
- **WHEN** an approver and a loan ops user each list their cases
- **THEN** neither list contains Joel's case
