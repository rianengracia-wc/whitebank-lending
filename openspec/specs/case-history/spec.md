# case-history Specification

## Purpose
Keeps a trustworthy, ordered record of everything that happens to a loan application, so staff and auditors can see who did what, when, and how the status changed.
## Requirements
### Requirement: Every state change appends a history entry
The system SHALL append exactly one history entry for every state change of an application, recording the actor (a user, or "system" for the automatic decision), the action, the time, the status before and the status after, and a note where useful. The system SHALL also append one entry, with the status before and after equal, for each document action on the case (an upload, an upload refused or not completed by the virus scan, a verification, a rejection); these are not state changes and never change the status. A document entry names the document type and version (and the reason for a rejection), never a file name or file content, and carries the label simulated because the scan result it reflects is simulated. The system SHALL append one entry by the actor system for each income check of a proof of income (`income_check_matched`, `income_check_mismatch`, `income_check_not_read`, `income_check_unavailable`) naming the document type and version and carrying the label simulated, never an income figure; its statuses are equal, except that the `income_check_mismatch` entry of an Auto-approved case is that case's state change to Referred and carries both statuses.

#### Scenario: AC-F1-28 every state change appends a history entry
- **GIVEN** a loan officer submits an application and it is decided Auto-approved
- **WHEN** anyone who may see the case reads its history
- **THEN** the history has an entry for the submission and an entry for the decision, each with actor, action, time, before status and after status, and the decision entry names "system" as actor and notes the outcome labelled "simulated"

#### Scenario: AC-F1-04 a new application starts its history at Submitted
- **GIVEN** a loan officer creates an application
- **WHEN** the history of that application is read
- **THEN** its first entry shows the status Submitted and the loan officer as actor

#### Scenario: AC-S5A-24 a document action appends an entry and leaves the status alone
- **GIVEN** a Referred case
- **WHEN** the loan officer uploads a clean PDF
- **THEN** the history gains one entry naming the type and version, labelled simulated, with Referred before and after, and the case is still Referred

#### Scenario: AC-S5B-13 an income check appends one entry without figures
- **GIVEN** a Referred case
- **WHEN** the loan officer uploads a proof of income that matches
- **THEN** the history gains the upload entry and one `income_check_matched` entry by system naming the type and version, labelled simulated, with Referred before and after and no income figure

#### Scenario: AC-S5B-04 a mismatch on an Auto-approved case is its state change
- **GIVEN** an Auto-approved case
- **WHEN** the loan officer uploads a proof of income with a mismatch
- **THEN** the history gains one `income_check_mismatch` entry by system from Auto-approved to Referred, labelled simulated, and no other entry for the status change

### Requirement: History is returned in order
The system SHALL return the history of an application from the oldest entry to the newest, and every entry SHALL carry the time it was written.

#### Scenario: Entries are in order
- **GIVEN** an application with several history entries
- **WHEN** a permitted user reads its history
- **THEN** the entries appear oldest first and each time is not earlier than the one before

### Requirement: History is append-only
The system SHALL NOT offer any way to edit or delete a history entry, and the database SHALL refuse any attempt to change or remove one.

#### Scenario: AC-F1-28 no endpoint edits or deletes an entry
- **GIVEN** an application with history
- **WHEN** a client tries to update or delete a history entry through the API
- **THEN** the request is refused and the history is unchanged

#### Scenario: AC-F1-28 the database refuses a change
- **GIVEN** a stored history entry
- **WHEN** a direct update or delete of that entry is attempted on the database
- **THEN** the database rejects it and the entry is unchanged

### Requirement: History covers the whole journey
The system SHALL record, in one history, the steps Submitted, decided Auto-approved, offer accepted, booking prepared, and booking approved with the status Booked, and SHALL show it to every role that may see the case. For a case escalated to Compliance, every role except Compliance SHALL see each entry's time, actor, action and status change without its note (no reason codes, no screening detail).

#### Scenario: Full F1 journey is readable
- **GIVEN** an application that was submitted, auto-approved, accepted, prepared for booking and approved
- **WHEN** a loan ops user reads its history
- **THEN** all five steps appear in order, ending with the status Booked

#### Scenario: History respects case visibility
- **GIVEN** an application still at Submitted or Auto-approved
- **WHEN** a loan ops user asks for its history
- **THEN** the answer is 403 and nothing is returned

#### Scenario: AC-S3-19 a redacted history for non-Compliance roles
- **GIVEN** Ramon's application is declined and escalated
- **WHEN** a loan officer and then Diane read its history
- **THEN** the loan officer sees the entries without notes and without KO_SANCTIONS, and Diane sees the full notes

### Requirement: History is written with its state change
The system SHALL write a history entry in the same unit of work as the state change, consent grant, re-grant or revocation (which leaves the status unchanged), or document action it describes, so a change that fails leaves no entry and an entry never exists without its change. The one exception is an upload that did not complete (refused by the virus scan, or the scan service unreachable): nothing else changed, so its entry is written alone, straight after the failure, and records that the upload did not complete.

#### Scenario: A failed change leaves no entry
- **GIVEN** a state change that fails part way
- **WHEN** the failure is reported
- **THEN** the application keeps its previous status and no history entry was added for it

#### Scenario: A successful change always has its entry
- **GIVEN** a state change that succeeds
- **WHEN** the application is read afterwards
- **THEN** its new status has a matching history entry

#### Scenario: AC-S10B-15 a consent change and its entry commit together
- **GIVEN** a consent revocation whose history entry cannot be written
- **WHEN** the failure is reported
- **THEN** the consent is still active and no consent event was stored

#### Scenario: AC-S10B-15 a successful consent change always has its entry
- **GIVEN** a consent grant that succeeds
- **WHEN** the consents and the history are read afterwards
- **THEN** the new consent event has exactly one matching history entry

#### Scenario: AC-S5A-24 a successful upload and its entry commit together
- **GIVEN** an upload whose version row insert fails part way
- **WHEN** the failure is reported
- **THEN** no version and no history entry for it exist

#### Scenario: AC-S5A-24 an upload that did not complete is recorded alone
- **GIVEN** a file that the simulated virus scan refuses
- **WHEN** the loan officer uploads it
- **THEN** nothing is stored and the history has one entry saying the upload was refused by the scan, naming the type only

### Requirement: The referral steps are recorded with their actors and the override reason
The history SHALL record, in order and with actor and time, the referral (by the system, naming the primary trigger), the recommendation (by the loan officer, with the override reason code and rationale), the approval, decline or escalation (by the approver, with the amount and limit for an escalation), the offer acceptance, the booking preparation and the booking approval. Every role that may see the case SHALL be able to read it (LND-WF-011).

#### Scenario: AC-F2-21 Joel's journey is readable across the four roles
- **GIVEN** Joel's application was referred, recommended by Paolo, approved by Rina, accepted, prepared by Marco and approved by Ella
- **WHEN** a loan officer reads its history
- **THEN** the entries appear in order with the system, Paolo, Rina, Paolo, Marco and Ella as actors, the referral entry names RF_THIN_FILE, and the recommendation entry carries the reason code and the rationale

#### Scenario: AC-F2-21 an escalation is recorded with the amount and the limit
- **GIVEN** an approval above Rina's limit was blocked
- **WHEN** the history is read
- **THEN** an Escalated entry names Rina, the amount and the limit

#### Scenario: AC-F2-21 the history of a case respects the visibility rule
- **GIVEN** a Referred application without a recommendation
- **WHEN** an approver asks for its history
- **THEN** the answer is 403

### Requirement: An outage and its retries are recorded in the history
When an external service is unavailable or needs a retry during a decision, the case history SHALL record it with the actor system, the action, the reason (for example "bureau unavailable"), the status before and after, the number of attempts and the label simulated (LND-WF-011, LND-IH-003).

#### Scenario: AC-S3-02 the outage entry has the full set of fields
- **GIVEN** Maria's application was Referred while the bureau was in outage
- **WHEN** staff read its history
- **THEN** the last entry has actor system, an action naming the referral, reason "bureau unavailable", status Submitted before and Referred after, 3 attempts, and the label simulated

#### Scenario: AC-S3-05 a timeout records the attempt count
- **GIVEN** Maria's application was Referred after the bureau timed out
- **WHEN** staff read its history
- **THEN** an entry shows the cause timeout and attempts 3

#### Scenario: AC-S3-07 a retry that worked is visible
- **GIVEN** the bureau failed twice and answered on the third attempt for Maria's application
- **WHEN** staff read its history
- **THEN** it shows a retry entry for each failed attempt and then the normal Decided: auto-approved entry

### Requirement: Every booking failure and retry is recorded
Each failed booking attempt, each automatic retry and each manual retry SHALL append a history entry with the actor, the attempt number, the outcome and the idempotency key reference, in the same transaction as the status change (LND-WF-011, LND-BKG-005).

#### Scenario: AC-S3-14 a failed booking appends entries with attempt numbers
- **GIVEN** the core switch is set to timeout and Ella approves a booking
- **WHEN** staff read the history
- **THEN** there are entries for attempts 1, 2 and 3, each with actor Ella, outcome failed and the idempotency key reference, followed by an entry that the status became Booking failed

#### Scenario: AC-S3-14 a manual retry appends its own entry
- **GIVEN** the application is Booking failed after 3 attempts and the switch is off
- **WHEN** Marco retries the booking
- **THEN** the history shows the next attempt number (4) with actor Marco, outcome booked, the same key reference, and the status change to Booked

#### Scenario: AC-S3-14 a refused retry appends nothing
- **WHEN** a retry is refused with 409 or 403
- **THEN** no history entry is added

### Requirement: Consent grants and revocations are recorded in the case history
The system SHALL append exactly one history entry when a consent is granted, granted again or revoked, recording the actor, the action ("grant_consent" or "revoke_consent"), the time, the unchanged status as both before and after, and a note with the consent type, the terms version and, for a revocation, the reason (for a grant after a revocation, a flag that it is a re-grant). The entry is not a state change and SHALL NOT alter the status; it stays append-only like every entry (LND-WF-011, LND-CMP-010).

#### Scenario: AC-S10B-15 a revocation appends one entry
- **GIVEN** an Auto-approved application
- **WHEN** a loan officer revokes the data processing consent with a reason
- **THEN** the history has one new last entry with the loan officer as actor, action "revoke_consent", status Auto-approved before and after, and a note with "data_processing", the terms version and the reason, and the application is still Auto-approved

#### Scenario: AC-S10B-15 a grant and a re-grant append one entry each
- **GIVEN** an application with marketing not given and data processing revoked
- **WHEN** a loan officer grants marketing and grants data processing again
- **THEN** the history has two new entries with action "grant_consent", the second noting a re-grant, and the status is unchanged

#### Scenario: AC-S10B-15 a refused request leaves no entry
- **WHEN** a request is refused (terms, already revoked, already active, missing reason, wrong role, Compliance review)
- **THEN** the history is unchanged

