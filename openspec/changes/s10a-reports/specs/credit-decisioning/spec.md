## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: A related-party applicant is always referred
When the KYC/AML result marks the applicant as a related party or insider, the decision SHALL add the system code RF_RELATED_PARTY after the knockouts and the score, so that an application that would otherwise auto-approve is Referred, and SHALL list it after the unavailable codes when the bureau could not be consulted. It SHALL NOT turn a knockout failure or a score under the decline threshold into a referral. The code is part of the code, not of the rule set: no rule-set version is added and every pinned version behaves the same for every applicant who is not a related party (LND-CMP-006, LND-DEC-006, Partial: not configurable).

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
