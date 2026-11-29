# case-history Specification

## Purpose
Keeps a trustworthy, ordered record of everything that happens to a loan application, so staff and auditors can see who did what, when, and how the status changed.
## Requirements
### Requirement: Every state change appends a history entry
The system SHALL append exactly one history entry for every state change of an application, recording the actor (a user, or "system" for the automatic decision), the action, the time, the status before and the status after, and a note where useful.

#### Scenario: AC-F1-28 every state change appends a history entry
- **GIVEN** a loan officer submits an application and it is decided Auto-approved
- **WHEN** anyone who may see the case reads its history
- **THEN** the history has an entry for the submission and an entry for the decision, each with actor, action, time, before status and after status, and the decision entry names "system" as actor and notes the outcome labelled "simulated"

#### Scenario: AC-F1-04 a new application starts its history at Submitted
- **GIVEN** a loan officer creates an application
- **WHEN** the history of that application is read
- **THEN** its first entry shows the status Submitted and the loan officer as actor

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
The system SHALL record, in one history, the steps Submitted, decided Auto-approved, offer accepted, booking prepared, and booking approved with the status Booked, and SHALL show it to every role that may see the case.

#### Scenario: Full F1 journey is readable
- **GIVEN** an application that was submitted, auto-approved, accepted, prepared for booking and approved
- **WHEN** a loan ops user reads its history
- **THEN** all five steps appear in order, ending with the status Booked

#### Scenario: History respects case visibility
- **GIVEN** an application still at Submitted or Auto-approved
- **WHEN** a loan ops user asks for its history
- **THEN** the answer is 403 and nothing is returned

### Requirement: History is written with its state change
The system SHALL write a history entry in the same unit of work as the state change it describes, so a change that fails leaves no entry and an entry never exists without its change.

#### Scenario: A failed change leaves no entry
- **GIVEN** a state change that fails part way
- **WHEN** the failure is reported
- **THEN** the application keeps its previous status and no history entry was added for it

#### Scenario: A successful change always has its entry
- **GIVEN** a state change that succeeds
- **WHEN** the application is read afterwards
- **THEN** its new status has a matching history entry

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

