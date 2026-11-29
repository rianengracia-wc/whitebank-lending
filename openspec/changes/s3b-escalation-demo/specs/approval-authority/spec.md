## ADDED Requirements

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
