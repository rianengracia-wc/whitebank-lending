# credit-decisioning Specification

## Purpose
Decides every submitted personal loan application at once with deterministic rules: knockouts, a cold-start scorecard and decision bands. Each decision keeps an immutable, reproducible record. This is a new capability.

## Requirements

### Requirement: A submitted application is decided at once
Submitting an application SHALL create it with status Submitted and decide it in the same request, so the response carries the decided status: Auto-approved, Referred or Declined (LND-DEC-001, LND-DEC-005).

#### Scenario: AC-F1-12 auto-approved outcome sets the status
- **GIVEN** Maria Santos applies for PHP 150,000.00 over 24 months
- **WHEN** the application is submitted
- **THEN** the response status is Auto-approved and the history shows Submitted then Auto-approved

#### Scenario: AC-F1-13 referred outcome sets the status
- **GIVEN** an applicant whose score falls in the refer band
- **WHEN** the application is submitted
- **THEN** the response status is Referred

#### Scenario: AC-F1-11 declined outcome sets the status
- **GIVEN** an applicant aged 19
- **WHEN** the application is submitted
- **THEN** the response status is Declined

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

### Requirement: Cold-start scorecard v1 scores the applicant
When no knockout hits, the system SHALL score the applicant with scorecard v1: base 580 plus points per factor, and SHALL record the points each factor contributed. Grade is A at 720 or more, B at 660 to 719, C at 600 to 659, D under 600 (LND-AIS-004).

#### Scenario: AC-F1-12 Maria scores 742 grade A
- **GIVEN** Maria Santos with a full bureau file, no delinquencies in 12 months, debt-to-income 18%, 6 years of credit history and 5 years of employment
- **WHEN** her application is decided
- **THEN** the score is 742, the grade is A and the outcome is Auto-approved

#### Scenario: AC-F1-12 per-factor points are listed
- **GIVEN** Maria's decision
- **WHEN** staff read the decision record
- **THEN** it lists base 580, bureau file +60, delinquencies +40, debt-to-income +30, credit history +20 and employment +12, summing to 742

#### Scenario: AC-F1-12 points tables follow scorecard v1
- **GIVEN** an applicant with a thin bureau file, 1 delinquency, debt-to-income 40%, 1 year of credit history and 0 years of employment
- **WHEN** the application is decided
- **THEN** the points are -30, 0, -10, 0 and 0, the score is 540 and the grade is D

### Requirement: Decision bands map score and amount to an outcome
After scoring, the system SHALL auto-approve a score of 700 or more when the requested amount is at most PHP 150,000.00, refer a score of 600 to 699, and auto-decline a score under 600. An amount above PHP 150,000.00 SHALL refer even in the approve band (LND-DEC-005).

#### Scenario: AC-F1-13 score 700 auto-approves and 699 refers
- **GIVEN** applicants scoring 700 and 699 who each request PHP 100,000.00
- **WHEN** each application is decided
- **THEN** the score 700 is Auto-approved and the score 699 is Referred with RF_GREY_ZONE

#### Scenario: AC-F1-13 score 600 refers and 599 declines
- **GIVEN** applicants scoring 600 and 599 who each request PHP 100,000.00
- **WHEN** each application is decided
- **THEN** the score 600 is Referred with RF_GREY_ZONE and the score 599 is Declined with SC_LOW_SCORE

#### Scenario: AC-F1-13 amount 150,000.00 auto-approves and 150,000.01 refers
- **GIVEN** an applicant in the approve band
- **WHEN** one application requests PHP 150,000.00 and another requests PHP 150,000.01
- **THEN** the first is Auto-approved and the second is Referred with RF_AMOUNT_ABOVE_LIMIT

### Requirement: Every decline and referral carries reason codes
Every Declined or Referred decision SHALL carry at least one reason code with staff text and borrower-safe text. Codes: KO_AGE, KO_SANCTIONS, KO_DEFAULT, KO_DTI, SC_LOW_SCORE, RF_GREY_ZONE, RF_AMOUNT_ABOVE_LIMIT, RF_THIN_FILE, and the system codes RF_BUREAU_UNAVAILABLE and RF_KYC_UNAVAILABLE for a service that could not be consulted, and RF_RELATED_PARTY for a related-party or insider applicant (LND-DEC-007, LND-CMP-007, LND-CMP-006). For a case escalated to Compliance, only Compliance SHALL see the code KO_SANCTIONS, the knockout results and the screening inputs; every other role SHALL see the generic borrower-safe reason only (compliance-screening).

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

#### Scenario: AC-CMP-03 the related-party code has staff and borrower-safe text
- **GIVEN** a referral for RF_RELATED_PARTY
- **WHEN** the staff text and the borrower-safe text are read
- **THEN** both exist, and the borrower-safe text mentions no relationship, no score, no threshold and no rule name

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

### Requirement: A decision can be reproduced by replay
POST /applications/{id}/decision/replay SHALL recompute the outcome and score from the stored inputs and the stored rule-set and scorecard versions, and return them. They MUST equal the stored outcome and score (LND-NFR-011).

#### Scenario: AC-F1-16 replay reproduces Maria's decision
- **GIVEN** Maria's decided application
- **WHEN** a user calls POST /applications/{id}/decision/replay
- **THEN** the response shows score 742 and outcome Auto-approved, equal to the stored record

#### Scenario: AC-F1-16 replay of a knockout decline
- **GIVEN** an application declined by a knockout
- **WHEN** a user calls POST /applications/{id}/decision/replay
- **THEN** the response shows the same Declined outcome and no score, equal to the stored record

#### Scenario: AC-F1-16 replay does not change the record
- **GIVEN** a decided application
- **WHEN** a user replays the decision
- **THEN** the stored decision record is unchanged

### Requirement: A decision record cannot be changed or removed
No endpoint SHALL update or delete a decision record, and the database SHALL refuse any update or delete of one (LND-CMP-010).

#### Scenario: AC-F1-17 no endpoint changes a record
- **GIVEN** a decided application
- **WHEN** a client sends PUT, PATCH or DELETE to /applications/{id}/decision
- **THEN** the response is a problem+json error and the record is unchanged

#### Scenario: AC-F1-17 the database refuses direct changes
- **GIVEN** a stored decision record
- **WHEN** an update or delete is attempted directly against the database
- **THEN** the database refuses it and the record is unchanged

### Requirement: The pinned rule-set version decides the application
The decision SHALL use the rule-set version pinned to the application at creation, even if a newer version has since been seeded, and the record SHALL name that version (LND-PC-006).

#### Scenario: AC-F1-10 decision uses the pinned version
- **GIVEN** an application pinned to rule set v1 and a newer rule set v2 now in force
- **WHEN** the application is decided and later replayed
- **THEN** the record names v1 and the replay uses v1

### Requirement: Referral triggers are named, ranked and part of the rule set
The decision SHALL evaluate the referral triggers of the pinned rule set after the knockouts and the score: RF_THIN_FILE (the bureau file is thin), RF_AMOUNT_ABOVE_LIMIT (the amount is above the maximum automatic amount) and RF_GREY_ZONE (the score is in the refer band). Every trigger that applies SHALL be listed as a reason code in that priority order, the first SHALL be the primary trigger, and any trigger SHALL refer the application unless it fails a knockout or scores under the decline threshold (LND-DEC-006, Partial: thin file, amount above the limit and grey zone).

#### Scenario: AC-F2-01 a thin file refers even when the score alone would approve
- **GIVEN** the rule set v2 and an applicant with a thin file, a score of 720 and an amount of PHP 100,000.00
- **WHEN** the application is decided
- **THEN** the outcome is Referred with RF_THIN_FILE as the primary trigger

#### Scenario: AC-F2-03 triggers are listed in priority order
- **GIVEN** an applicant with a thin file requesting PHP 200,000.00
- **WHEN** the application is decided
- **THEN** the reason codes list RF_THIN_FILE first and RF_AMOUNT_ABOVE_LIMIT second, and the decision names RF_THIN_FILE as primary

#### Scenario: AC-F2-02 a knockout is never turned into a referral
- **GIVEN** a thin-file applicant who is under the minimum age
- **WHEN** the application is decided
- **THEN** it is Declined by the knockout and not Referred

### Requirement: A new rule-set version carries the referral triggers and the authority limits, and applications keep their own
The referral triggers and the per-approver authority limits SHALL be part of a new rule-set version (v2) seeded alongside v1. Applications created afterwards SHALL pin v2. An application pinned to v1 SHALL keep v1, and its stored decision SHALL replay identically (PRD P1, ADR-005).

#### Scenario: AC-F2-05 a new application pins v2 and a v1 application replays unchanged
- **GIVEN** Maria's application decided under v1 and Joel's submitted now
- **WHEN** each decision is replayed
- **THEN** Maria's replay equals her stored v1 decision (Auto-approved, score 742), and Joel's is pinned to v2 with RF_THIN_FILE and Rina's limit of PHP 1,000,000.00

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

### Requirement: A related-party applicant is always referred
When the KYC/AML result marks the applicant as a related party or insider, the decision SHALL add the system code RF_RELATED_PARTY after the knockouts and the score, so an application that would auto-approve is Referred; with the bureau unavailable it is listed after the unavailable codes. A knockout failure or a score under the decline threshold SHALL still decline. No rule-set version is added (LND-CMP-006, LND-DEC-006, Partial: not configurable).

#### Scenario: AC-CMP-01 a related party in the approve band is referred
- **GIVEN** a related-party applicant with a score of 742 and an amount of PHP 100,000.00
- **WHEN** the application is decided
- **THEN** the outcome is Referred with RF_RELATED_PARTY as the primary trigger, and it is not Auto-approved

#### Scenario: AC-CMP-02 a knockout or a low score still declines
- **GIVEN** a related-party applicant under the minimum age, and another with a score under 600
- **WHEN** each application is decided
- **THEN** the first is Declined by the knockout and the second with SC_LOW_SCORE, and neither is Referred

#### Scenario: AC-CMP-04 the decision record stores the flag and replays
- **GIVEN** a related-party application is Referred
- **WHEN** its decision is read and replayed
- **THEN** the record holds the inputs including the related-party flag and the code, and the replay returns the same outcome and codes

#### Scenario: AC-CMP-06 Maria, Joel and Ramon decide as before
- **GIVEN** the F1, F2 and F6 personas, none of which is a related party
- **WHEN** each application is decided
- **THEN** Maria is Auto-approved with score 742, Joel is Referred with score 612 and RF_THIN_FILE first, and Ramon is Declined with KO_SANCTIONS, with the same rule-set version as before
