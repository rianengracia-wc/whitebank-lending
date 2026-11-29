## MODIFIED Requirements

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
