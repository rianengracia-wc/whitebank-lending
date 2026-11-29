## MODIFIED Requirements

### Requirement: Every state change appends a history entry
The system SHALL append exactly one history entry for every state change of an application, recording the actor (a user, or "system" for the automatic decision), the action, the time, the status before and the status after, and a note where useful. The system SHALL also append one entry, with the status before and after equal, for each document action on the case (an upload, an upload refused or not completed by the virus scan, a verification, a rejection); these are not state changes and never change the status. A document entry names the document type and version (and the reason for a rejection), never a file name or file content, and carries the label simulated because the scan result it reflects is simulated.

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

### Requirement: History is written with its state change
The system SHALL write a history entry in the same unit of work as the state change or document action it describes, so a change that fails leaves no entry and an entry never exists without its change. The one exception is an upload that did not complete (refused by the virus scan, or the scan service unreachable): nothing else changed, so its entry is written alone, straight after the failure, and records that the upload did not complete.

#### Scenario: A failed change leaves no entry
- **GIVEN** a state change that fails part way
- **WHEN** the failure is reported
- **THEN** the application keeps its previous status and no history entry was added for it

#### Scenario: A successful change always has its entry
- **GIVEN** a state change that succeeds
- **WHEN** the application is read afterwards
- **THEN** its new status has a matching history entry

#### Scenario: AC-S5A-24 a successful upload and its entry commit together
- **GIVEN** an upload whose version row insert fails part way
- **WHEN** the failure is reported
- **THEN** no version and no history entry for it exist

#### Scenario: AC-S5A-24 an upload that did not complete is recorded alone
- **GIVEN** a file that the simulated virus scan refuses
- **WHEN** the loan officer uploads it
- **THEN** nothing is stored and the history has one entry saying the upload was refused by the scan, naming the type only
