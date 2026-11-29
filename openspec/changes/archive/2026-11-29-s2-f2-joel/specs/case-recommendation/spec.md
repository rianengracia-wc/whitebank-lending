## Purpose
Lets a loan officer turn a referred case into a recommendation for the approver (approve, decline or counter-offer) and forces the reason for departing from the automated outcome to be captured.

## ADDED Requirements

### Requirement: A loan officer records a recommendation on a referred case
A loan officer SHALL be able to record one recommendation of approve, decline or counter-offer on a Referred application. The case SHALL become Recommended, and the recommendation SHALL store its author and time (LND-WF-006).

#### Scenario: AC-F2-08 the officer recommends a counter-offer
- **GIVEN** Joel's application is Referred
- **WHEN** Paolo records a counter-offer recommendation of PHP 120,000.00 over 36 months with a reason code and a rationale
- **THEN** the application is Recommended, and the recommendation shows Paolo, the time, the decision and the terms

#### Scenario: AC-F2-08 only a referred case can be recommended
- **WHEN** a loan officer records a recommendation on an application that is Auto-approved, Recommended or Booked
- **THEN** the answer is 409 and nothing changes

### Requirement: A counter-offer stays within the product limits
A counter-offer recommendation SHALL carry an amount and a tenor that are within the product limits (PHP 20,000.00 to PHP 500,000.00 and 6 to 60 months for the personal loan). The amount SHALL be a decimal string with at most two decimals (LND-WF-009, LND-PC-002).

#### Scenario: AC-F2-09 PHP 120,000.00 over 36 months is accepted
- **GIVEN** Joel's application is Referred
- **WHEN** the officer recommends a counter-offer of "120000.00" over 36 months
- **THEN** the recommendation is stored with exactly those terms

#### Scenario: AC-F2-09 out-of-limit terms are rejected naming the field
- **WHEN** the officer recommends a counter-offer of "10000.00" over 36 months, "600000.00" over 36 months, "120000.00" over 3 months, "120000.00" over 72 months, or an amount sent as a JSON number
- **THEN** each answer is 422 naming the offending field (amount or tenor) and nothing is stored

### Requirement: A recommendation needs a reason code and a rationale
Every recommendation on a referred case departs from the automated outcome (refer), so it SHALL carry a reason code from the seeded override reason list and a free-text rationale of at least 10 characters, and both SHALL be stored with it (LND-AIS-011, Partial: no monitoring feed).

#### Scenario: AC-F2-10 a recommendation without a reason code or a rationale is rejected
- **WHEN** the officer recommends without a reason code, with a reason code that is not in the list, or with a missing or too short rationale
- **THEN** each answer is 422 naming the field (reasonCode or rationale) and the case stays Referred

#### Scenario: AC-F2-10 the reason code and rationale are stored
- **WHEN** the officer recommends with reason code OV_MITIGATING_FACTORS and a rationale
- **THEN** both are stored with the recommendation and returned when the case is read

### Requirement: The reasons are served to the roles that choose one
The override reasons SHALL be readable by the loan officer, who picks one to recommend, and by the approver, who picks one to decline. Loan ops, the supervisor and anonymous callers SHALL be refused.

#### Scenario: AC-F2-10 the approver can read the override reasons
- **WHEN** the officer, the approver, loan ops, the supervisor and an anonymous caller each ask for the override reasons
- **THEN** the officer and the approver receive the five codes, loan ops and the supervisor get 403 and the anonymous caller gets 401

### Requirement: Only a loan officer can recommend
Recommending SHALL be allowed only for the loan officer role. An approver, loan ops and the supervisor SHALL be refused with 403 and nothing SHALL change (LND-WF-005).

#### Scenario: AC-F2-11 the other roles are refused
- **GIVEN** Joel's application is Referred
- **WHEN** an approver, a loan ops user and the supervisor each try to record a recommendation
- **THEN** each answer is 403, the application stays Referred and no recommendation exists

### Requirement: An override is visible to the approver
A recommendation SHALL be marked as an override in the approver's queue and in the case view, showing its reason code and rationale (LND-AIS-011).

#### Scenario: AC-F2-24 the approver's queue marks the override
- **GIVEN** Paolo recommended a counter-offer on Joel's case
- **WHEN** the approver lists her queue and opens the case
- **THEN** the row and the case are marked Override and show OV_MITIGATING_FACTORS and the rationale

### Requirement: A recommendation references the decision record it answers
A recommendation SHALL be stored as its own immutable row that references the decision record of the referral and SHALL NOT modify that record (ADR-005 R3).

#### Scenario: AC-F2-08 the recommendation references the decision record and leaves it unchanged
- **GIVEN** Joel's application was Referred with a stored decision record
- **WHEN** the officer recommends and the recommendation and the decision record are read
- **THEN** the recommendation holds the decision record's id and the decision record is unchanged
