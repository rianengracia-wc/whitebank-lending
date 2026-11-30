# compliance-screening Specification

## Purpose
Defines what happens to an application that fails sanctions screening: the decline, the escalation to Compliance, the read-only case, and what each role may see of it (PRD module CMP).
## Requirements
### Requirement: A sanctions decline is escalated to the Compliance queue
When an application is Declined by the sanctions knockout, the system SHALL escalate it to Compliance in the same transaction as the decision: the status stays Declined, a Compliance escalation is stored with the time and the sanctions detail, and a history entry records the escalation (LND-CMP-005, Partial: no pre-disbursement re-screen, no AML export).

#### Scenario: AC-S3-18 Ramon's case is escalated when it is declined
- **WHEN** a loan officer submits Ramon Cruz's application
- **THEN** it is Declined and, at once, listed in the Compliance queue, and its history, read as Compliance, has an entry "Escalated to Compliance" with actor system

#### Scenario: AC-S3-18 other declines are not escalated
- **WHEN** applications declined for age, existing default or debt-to-income are submitted
- **THEN** none appears in the Compliance queue

### Requirement: An escalated case is read-only for every role
A case escalated to Compliance SHALL be flagged read-only. No role SHALL be able to recommend, approve, decline, edit, accept an offer on, or book it; each such action SHALL be refused with 409 and the message that the case is under Compliance review, and nothing SHALL change (LND-CMP-005, LND-CMP-011).

#### Scenario: AC-S3-18 the case is flagged read-only
- **GIVEN** Ramon's case is escalated
- **WHEN** any role that may open it reads the case
- **THEN** it shows the read-only flag and the status Declined

#### Scenario: AC-S3-18 no role can act on it
- **GIVEN** Ramon's case is escalated
- **WHEN** a loan officer recommends or accepts the offer, an approver approves or declines, and loan ops or the supervisor prepares or approves a booking
- **THEN** each answers 409 or 403 and the status, the recommendation, the approval, the booking and the history are unchanged

### Requirement: Compliance sees the sanctions detail and other roles do not
`GET /queues/compliance` SHALL list the escalated cases for Compliance only. `GET /applications/{id}/compliance` SHALL return the sanctions detail (the knockout, the staff reason, the screening result and its raw simulated response, the escalation time) to Compliance only. For every other role the case SHALL show only the status Declined, the read-only flag and the borrower-safe reason: the decision and the history SHALL NOT expose the code KO_SANCTIONS, the screening result, the score inputs or any mention of sanctions (LND-CMP-005, LND-CMP-011, A24).

#### Scenario: AC-S3-19 Diane opens the case with the detail
- **GIVEN** Ramon's case is escalated
- **WHEN** Diane opens the Compliance queue and the case
- **THEN** the queue lists it with the amount and the time, and the compliance detail shows KO_SANCTIONS, the staff reason, the screening result and the label simulated

#### Scenario: AC-S3-19 a loan officer sees only the status and a safe reason
- **GIVEN** Ramon's case is escalated
- **WHEN** a loan officer opens the case, its decision and its history
- **THEN** they show Declined, the read-only flag and the generic borrower-safe text, and no response contains KO_SANCTIONS, "sanction" or the screening result

#### Scenario: AC-S3-19 other roles cannot read the compliance detail
- **WHEN** a loan officer, an approver, loan ops, the supervisor or the demo operator reads the compliance detail or the Compliance queue
- **THEN** each answers 403

#### Scenario: AC-S3-19 an application that is not escalated has no compliance detail
- **WHEN** Diane reads the compliance detail of Maria's application, or of an unknown application id
- **THEN** the answers are 403 and 404 respectively

