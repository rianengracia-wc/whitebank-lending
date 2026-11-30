## MODIFIED Requirements

### Requirement: Every decline and referral carries reason codes
Every Declined or Referred decision SHALL carry at least one reason code with staff text and borrower-safe text. Codes: KO_AGE, KO_SANCTIONS, KO_DEFAULT, KO_DTI, SC_LOW_SCORE, RF_GREY_ZONE, RF_AMOUNT_ABOVE_LIMIT, RF_THIN_FILE, and the system codes RF_BUREAU_UNAVAILABLE and RF_KYC_UNAVAILABLE for a service that could not be consulted (LND-DEC-007, LND-CMP-007). For a case escalated to Compliance, only Compliance SHALL see the code KO_SANCTIONS, the knockout results and the screening inputs; every other role SHALL see the generic borrower-safe reason only (compliance-screening).

#### Scenario: AC-F1-14 every decline and referral has a reason code
- **GIVEN** a Declined decision and a Referred decision
- **WHEN** staff read each decision record
- **THEN** each lists at least one of the reason codes with its staff text

#### Scenario: AC-F1-14 borrower-safe text hides internals
- **GIVEN** a decline for SC_LOW_SCORE and a referral for RF_GREY_ZONE
- **WHEN** the borrower-safe text is read
- **THEN** it shows no score, no threshold and no rule name

#### Scenario: AC-F1-14 sanctions text does not mention sanctions
- **GIVEN** a decline for KO_SANCTIONS
- **WHEN** the borrower-safe text is read
- **THEN** it does not mention sanctions or screening

#### Scenario: AC-F2-03 the thin-file code has staff and borrower-safe text
- **GIVEN** a referral for RF_THIN_FILE
- **WHEN** the staff text and the borrower-safe text are read
- **THEN** both exist, and the borrower-safe text shows no score, no threshold and no rule name

#### Scenario: AC-S3-01 the unavailable codes have staff and borrower-safe text
- **GIVEN** a referral for RF_BUREAU_UNAVAILABLE and one for RF_KYC_UNAVAILABLE
- **WHEN** the staff text and the borrower-safe text are read
- **THEN** both exist for each, and the borrower-safe text shows no score, no threshold and no rule name

### Requirement: Each decision creates one immutable decision record
Each decision SHALL create exactly one decision record holding the inputs snapshot, rule-set version, scorecard version, a pass or fail result per knockout (a rule whose data was not available is marked not evaluated), score, grade, band (the score, grade and band are empty when the bureau was not consulted), per-factor points, reason codes, outcome, which services were consulted, the label "simulated" and the time (LND-NFR-011). For a case escalated to Compliance, only Compliance SHALL see the code KO_SANCTIONS, the knockout results and the screening inputs; every other role SHALL see the generic borrower-safe reason only (compliance-screening).

#### Scenario: AC-F1-15 record holds all fields
- **GIVEN** Maria's application has been decided
- **WHEN** a user calls GET /applications/{id}/decision
- **THEN** the record shows inputs, rule-set v1, scorecard v1, knockout results, score 742, grade A, band, per-factor points, outcome, the label "simulated" and the time

#### Scenario: AC-F1-15 one record per decision
- **GIVEN** an application has been decided once
- **WHEN** the record is read repeatedly
- **THEN** the same single record is returned and no second record exists

#### Scenario: AC-S3-04 a record can mark a service as not consulted
- **GIVEN** an application decided while the bureau was unavailable
- **WHEN** staff read the decision record
- **THEN** the bureau is shown as not consulted, the rules that need it are marked not evaluated, and there is no score, grade or band

### Requirement: Knockout rules run before any score
The system SHALL evaluate the knockout rules first: age under 21 or over 65, a sanctions hit, an existing default, and debt-to-income above 45% (monthly obligations divided by monthly income). Any hit SHALL decline the application, and no score SHALL be computed (LND-DEC-002). For a case escalated to Compliance, only Compliance SHALL see the code KO_SANCTIONS, the knockout results and the screening inputs; every other role SHALL see the generic borrower-safe reason only (compliance-screening). A knockout whose data was not available SHALL NOT be evaluated.

#### Scenario: AC-F1-11 age under 21 is declined before any score
- **GIVEN** an applicant aged 19 whose other data is clean
- **WHEN** the application is submitted
- **THEN** the outcome is Declined with reason code KO_AGE and the record holds no score

#### Scenario: AC-F1-11 age over 65 is declined before any score
- **GIVEN** an applicant aged 66 whose other data is clean
- **WHEN** the application is submitted
- **THEN** the outcome is Declined with reason code KO_AGE and the record holds no score

#### Scenario: AC-F1-11 sanctions hit is declined before any score
- **GIVEN** an applicant with a sanctions hit
- **WHEN** the application is submitted
- **THEN** the outcome is Declined with reason code KO_SANCTIONS and the record holds no score, as Compliance reads it (other roles read the redacted view)

#### Scenario: AC-F1-11 existing default is declined before any score
- **GIVEN** an applicant with an existing default
- **WHEN** the application is submitted
- **THEN** the outcome is Declined with reason code KO_DEFAULT and the record holds no score

#### Scenario: AC-F1-11 debt-to-income above 45% is declined before any score
- **GIVEN** an applicant whose debt-to-income is 50%
- **WHEN** the application is submitted
- **THEN** the outcome is Declined with reason code KO_DTI and the record holds no score

#### Scenario: AC-F1-11 debt-to-income at exactly 45% passes the knockout
- **GIVEN** an applicant whose debt-to-income is exactly 45% and who hits no other knockout
- **WHEN** the application is submitted
- **THEN** the debt-to-income rule passes and a score is computed

#### Scenario: AC-S3-19 other roles read a redacted sanctions decline
- **GIVEN** an applicant with a sanctions hit was declined
- **WHEN** a loan officer reads the decision and replays it
- **THEN** the outcome is Declined and the only reason is the generic borrower-safe text, with no KO_SANCTIONS, no rule results and no screening inputs

## ADDED Requirements

### Requirement: An outage decision is recorded with the unavailable service marked not consulted
A decision made while the bureau or KYC/AML was unavailable SHALL store one immutable decision record that marks that service as not consulted (no data for it, not an empty file), holds the rule-set and scorecard versions and the outcome Refer, has no score, and is labelled simulated. The record SHALL be replayable (LND-NFR-011, ADR-005).

#### Scenario: AC-S3-04 the outage record marks the bureau as not consulted
- **GIVEN** Maria's application was Referred while the bureau was in outage
- **WHEN** a loan officer reads its decision
- **THEN** it shows the bureau as not consulted, the rule-set and scorecard versions, outcome refer, reason code RF_BUREAU_UNAVAILABLE, no score, and the label simulated

#### Scenario: AC-S3-04 the outage record is replayable
- **GIVEN** the same decision record
- **WHEN** it is replayed
- **THEN** the replay returns outcome refer and RF_BUREAU_UNAVAILABLE and matchesStored is true

#### Scenario: AC-S3-06 the raw malformed reply is stored with the check result
- **GIVEN** Maria's application was Referred after a malformed bureau reply
- **WHEN** the stored bureau check result is read
- **THEN** it records the status unavailable with cause malformed, and its raw response is the reply as it was received

### Requirement: A sanctions hit declines before any score
A simulated sanctions hit SHALL decline the application through the existing knockout KO_SANCTIONS before any score is computed, whatever the amount and whatever else is known; Ramon Cruz's application for PHP 50,000.00 is the example (LND-CMP-005, LND-DEC-002).

#### Scenario: AC-S3-16 Ramon's application is declined by the sanctions knockout
- **WHEN** a loan officer submits Ramon Cruz's application for PHP 50,000.00
- **THEN** the status is Declined, the reason code is KO_SANCTIONS, and the decision has no score, grade or band

#### Scenario: AC-S3-16 the sanctions knockout wins over a bureau outage
- **GIVEN** the bureau switch is set to outage
- **WHEN** Ramon Cruz's application is submitted
- **THEN** it is Declined with KO_SANCTIONS, not Referred

### Requirement: A sanctions decline gives the borrower safe text
The decline for a sanctions hit SHALL carry the staff reason code KO_SANCTIONS with staff text, and borrower-safe text that is generic and shows no score, no rule name and no mention of sanctions, so the borrower is not tipped off (LND-DEC-007, A24).

#### Scenario: AC-S3-17 the borrower text is generic
- **GIVEN** Ramon's application is Declined by KO_SANCTIONS
- **WHEN** the borrower-safe text is read
- **THEN** it is the generic decline text and does not contain the words sanction, screening, watchlist, score or KO_SANCTIONS

#### Scenario: AC-S3-17 the staff reason code names the knockout
- **GIVEN** the same decision
- **WHEN** Compliance reads the decision
- **THEN** the reason code is KO_SANCTIONS with the staff text "Sanctions screening returned a hit"

### Requirement: A sanctions decline stores a decision record
The sanctions decline SHALL store one immutable decision record holding the inputs snapshot, the rule-set and scorecard versions, the knockout result, the reason codes, the outcome Decline and the label simulated (LND-NFR-011).

#### Scenario: AC-S3-20 Ramon's decision record is complete and replayable
- **GIVEN** Ramon's application is Declined
- **WHEN** Compliance reads and replays its decision
- **THEN** the record has the inputs, versions, the sanctions rule as failed and the others passed, reason code KO_SANCTIONS, outcome decline and the label simulated, and the replay matches it
