# approval-authority Specification

## Purpose
TBD - created by archiving change s2-f2-joel. Update Purpose after archive.
## Requirements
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

### Requirement: Acting on a case in the wrong state returns 409
An action SHALL be allowed only in the state that permits it. Recommending on a case that is not Referred, approving or declining a case that is not Recommended (a Declined case, for instance), and marking an offer accepted before the application is approved SHALL each answer 409 with a readable message, and nothing SHALL change (LND-WF-005).

#### Scenario: AC-S3-27 a recommendation on a case that is not referred
- **GIVEN** Maria's application is Auto-approved
- **WHEN** a loan officer records a recommendation on it
- **THEN** the answer is 409 with a readable message and no recommendation is stored

#### Scenario: AC-S3-27 an approval of a Declined case
- **GIVEN** Ramon's application, or a knockout decline, is Declined
- **WHEN** an approver approves it
- **THEN** the answer is 409 and the status and history are unchanged

#### Scenario: AC-S3-27 an offer marked accepted before approval
- **GIVEN** Joel's application is Referred or Recommended
- **WHEN** a loan officer marks the offer accepted
- **THEN** the answer is 409 and the status is unchanged

#### Scenario: AC-S3-27 the message is readable
- **WHEN** any of the requests above is refused
- **THEN** the body is problem JSON whose detail says in plain words what state the case is in and what was refused, with no internal names or stack


### Requirement: A seeded approver with a low limit makes escalation demonstrable
The seed SHALL include a second user with the role approver (Carlos Mendoza, username `carlos`) whose authority limit in the seeded rule set v2 is PHP 100,000.00. Rina Aquino's limit of PHP 1,000,000.00 and every existing flow SHALL stay as they are. Carlos SHALL be judged by the same rules as any approver: an approval above his limit is refused with 403 and escalated (LND-WF-004, PRD P1: the limit comes from the pinned rule set).

#### Scenario: AC-S3B-01 a PHP 150,000 case is escalated for the low-limit approver
- **GIVEN** a Recommended application of PHP 150,000.00 pinned to rule set v2 and recommended by Paolo
- **WHEN** Carlos approves it
- **THEN** the answer is 403 saying the amount is above his limit of PHP 100,000.00, the application is Escalated, and the history shows the escalation with Carlos, PHP 150,000.00 and PHP 100,000.00

#### Scenario: AC-S3B-01 the same case is approved by Rina
- **GIVEN** a Recommended application of PHP 150,000.00 pinned to rule set v2
- **WHEN** Rina approves it
- **THEN** the application is Approved and Rina's limit is still PHP 1,000,000.00

#### Scenario: AC-S3B-02 Carlos can approve within his limit
- **GIVEN** Recommended applications of PHP 100,000.00 and PHP 100,000.01
- **WHEN** Carlos approves each
- **THEN** the first is Approved and the second is blocked and Escalated

#### Scenario: AC-S3B-03 the seeded users gain exactly one approver
- **WHEN** the seeded rule set v2 and users are read
- **THEN** `authorityLimits` holds Rina at PHP 1,000,000.00 and Carlos at PHP 100,000.00, and Carlos signs in with the demo password and the role approver
