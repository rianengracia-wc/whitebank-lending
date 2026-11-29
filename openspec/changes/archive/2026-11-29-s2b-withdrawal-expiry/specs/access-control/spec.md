## MODIFIED Requirements

### Requirement: Case visibility follows the role
Loan officers SHALL see every application. Approvers SHALL see only applications that have a recommendation. Loan ops and the supervisor SHALL see only applications that have reached Offer accepted or later and are not Withdrawn, Cancelled or Expired. Compliance SHALL see only applications escalated to Compliance, and the demo operator SHALL see none. The approver SHALL keep read access to a Withdrawn, Cancelled or Expired case that has a recommendation. Opening any other application SHALL answer 403 (LND-WF-002, Partial: role queues only; no assignment rules).

#### Scenario: role visibility, loan officer sees every application
- **GIVEN** applications in several statuses
- **WHEN** a loan officer lists applications
- **THEN** all of them are returned

#### Scenario: role visibility, loan ops sees only accepted cases onward
- **GIVEN** one application at Auto-approved and one at Offer accepted
- **WHEN** loan ops lists applications
- **THEN** only the Offer accepted one is returned

#### Scenario: role visibility, loan ops cannot open a case that has not been accepted
- **WHEN** loan ops opens an application that is still Auto-approved
- **THEN** the answer is 403

#### Scenario: AC-F2-07 the approver sees only cases that have a recommendation
- **GIVEN** one Referred application without a recommendation and one Recommended application
- **WHEN** an approver lists applications
- **THEN** only the Recommended one is returned

#### Scenario: AC-F2-07 the approver cannot open a referred case without a recommendation
- **WHEN** an approver opens an application that is Referred or Auto-approved
- **THEN** the answer is 403 and its decision and history are not returned

#### Scenario: AC-F2-07 loan ops cannot open a referred or recommended case
- **WHEN** a loan ops user opens an application that is Referred, Recommended, Approved or Escalated
- **THEN** the answer is 403

#### Scenario: AC-S3-19 Compliance sees only escalated cases
- **GIVEN** one application escalated to Compliance and one Referred application
- **WHEN** Compliance lists applications and opens each
- **THEN** only the escalated one is listed and opening the other answers 403

#### Scenario: AC-S3-24 the demo operator sees no case
- **WHEN** the demo operator lists or opens an application
- **THEN** the answer is 403

#### Scenario: AC-S2B-10 loan ops lose sight of a closed case
- **GIVEN** an Offer accepted application that a loan officer then withdraws
- **WHEN** loan ops lists applications and opens that one
- **THEN** it is not listed and opening it answers 403, while the loan officer still finds it and an approver who recommended it can still read it
