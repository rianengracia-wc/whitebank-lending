## Purpose
Lets an approver decide a recommended case only within her own authority limit, escalates what is above it, and keeps the person who recommends apart from the person who approves.

## ADDED Requirements

### Requirement: The approver approves a recommended case within her limit
An approver SHALL be able to approve a Recommended application whose recommended amount is at most her authority limit. The application SHALL become Approved, the recommended terms SHALL become the offer, and a history entry SHALL record the approver and time (LND-WF-004).

#### Scenario: AC-F2-12 Rina approves Joel's counter-offer
- **GIVEN** Joel's application is Recommended with PHP 120,000.00 over 36 months and Rina's limit is PHP 1,000,000.00
- **WHEN** Rina approves it
- **THEN** the application is Approved and its offer is PHP 120,000.00 over 36 months

### Requirement: An approval above the limit is blocked and escalated
When the recommended amount is above the approver's authority limit the approval SHALL be refused with 403 and a message that names the limit, and the application SHALL become Escalated with a history entry naming the approver, the amount and the limit. The block and the escalation SHALL be atomic (LND-WF-004).

#### Scenario: AC-F2-13 an amount of limit plus 0.01 is blocked and escalated
- **GIVEN** a Recommended application of PHP 1,000,000.01 and Rina's limit of PHP 1,000,000.00
- **WHEN** Rina approves it
- **THEN** the answer is 403 saying the amount is above her limit of PHP 1,000,000.00, the application is Escalated, and the history shows the escalation with Rina, the amount and the limit

#### Scenario: AC-F2-13 an amount exactly at the limit is approved
- **GIVEN** a Recommended application of PHP 1,000,000.00
- **WHEN** Rina approves it
- **THEN** the application is Approved

#### Scenario: AC-F2-13 an escalated case cannot be approved again
- **GIVEN** an Escalated application
- **WHEN** the approver tries to approve it
- **THEN** the answer is 409 and nothing changes

### Requirement: The authority limit comes from the pinned configuration and is enforced by the API
Each approver's limit SHALL be read from the seeded rule-set configuration pinned to the application (ADR-003 R3), SHALL be enforced in the API and not only the UI, and SHALL be tested at the exact boundary. A user without a limit SHALL not be able to approve (LND-WF-004, Partial: amount limit per approver, no risk-grade dimension; PRD P1: an in-flight application keeps its configuration version).

#### Scenario: AC-F2-14 a new configuration version changes the limit for new applications only
- **GIVEN** a rule-set version whose limit for Rina is PHP 100,000.00, a Recommended application pinned to it, and another Recommended application of the same amount pinned to the version with PHP 1,000,000.00
- **WHEN** Rina approves both applications of PHP 120,000.00
- **THEN** the first is Escalated and the second is Approved, each judged by its own pinned limit, with no code change

#### Scenario: AC-F2-14 the limit boundary is exact
- **WHEN** Rina approves Recommended applications of PHP 999,999.99, PHP 1,000,000.00 and PHP 1,000,000.01
- **THEN** the first two are Approved and the third is blocked and Escalated

### Requirement: The approver needs a recommendation and cannot approve her own
An approver SHALL NOT approve an application that has no recommendation, and SHALL NOT approve an application whose recommendation she authored herself (maker-checker on the override). Each refusal SHALL change nothing (LND-WF-005).

#### Scenario: AC-F2-15 a case without a recommendation cannot be approved
- **GIVEN** Joel's application is Referred and has no recommendation
- **WHEN** Rina approves it
- **THEN** the answer is 409 and the application stays Referred

#### Scenario: AC-F2-15 a recommendation to decline cannot be approved
- **GIVEN** a Recommended application whose recommendation is to decline
- **WHEN** Rina approves it
- **THEN** the answer is 409 and the application stays Recommended (she declines it instead)

#### Scenario: AC-F2-15 an approver cannot approve her own recommendation
- **GIVEN** a Recommended application whose recommendation was authored by Rina
- **WHEN** Rina approves it
- **THEN** the answer is 403 and the application stays Recommended

### Requirement: Only the approver can approve
The loan officer, loan ops and the supervisor SHALL be refused with 403 when they try to approve a recommended case, including the officer approving her own recommendation. Nothing SHALL change (LND-CMP-011).

#### Scenario: AC-F2-16 the other roles cannot approve
- **GIVEN** Joel's application is Recommended by Paolo
- **WHEN** Paolo, Marco and Ella each try to approve it
- **THEN** each answer is 403 and the application stays Recommended

### Requirement: The approver may decline instead
An approver SHALL be able to decline a Recommended application with a reason code and a rationale. The application SHALL become Declined, and the decline SHALL carry reason codes and the borrower-safe text (LND-DEC-007).

#### Scenario: AC-F2-17 the approver declines Joel's case
- **GIVEN** Joel's application is Recommended
- **WHEN** Rina declines it with a reason code and a rationale
- **THEN** the application is Declined, the decision shows the reason codes with their borrower-safe text, and the history records Rina

#### Scenario: AC-F2-17 a decline without a reason is rejected
- **WHEN** Rina declines without a reason code or a rationale
- **THEN** the answer is 422 naming the missing field and the application stays Recommended

### Requirement: An approval references the decision record it answers
An approval, decline or escalation SHALL be stored as its own immutable row that references the decision record of the application and SHALL NOT modify that record (ADR-005 R3).

#### Scenario: AC-F2-12 the approval references the decision record and leaves it unchanged
- **GIVEN** Joel's application was decided, recommended and approved
- **WHEN** the approval and the decision record are read
- **THEN** the approval holds the decision record's id and the decision record is byte-for-byte as it was stored at the referral
