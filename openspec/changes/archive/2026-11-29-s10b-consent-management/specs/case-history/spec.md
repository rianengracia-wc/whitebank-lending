## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: History is written with its state change
The system SHALL write a history entry in the same unit of work as the change it describes, either a state change or a consent grant, re-grant or revocation (which leaves the status unchanged), so a change that fails leaves no entry and an entry never exists without its change.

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
