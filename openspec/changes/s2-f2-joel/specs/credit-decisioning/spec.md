## ADDED Requirements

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

### Requirement: A new rule-set version carries the referral triggers and applications keep their own
The referral triggers SHALL be part of a new rule-set version (v2) seeded alongside v1. Applications created afterwards SHALL pin v2. An application pinned to v1 SHALL keep v1, and its stored decision SHALL replay identically (PRD P1, ADR-005).

#### Scenario: AC-F2-05 a new application pins v2 and a v1 application replays unchanged
- **GIVEN** Maria's application decided under v1 and Joel's submitted now
- **WHEN** each decision is replayed
- **THEN** Maria's replay equals her stored v1 decision (Auto-approved, score 742), and Joel's is pinned to v2 with RF_THIN_FILE
