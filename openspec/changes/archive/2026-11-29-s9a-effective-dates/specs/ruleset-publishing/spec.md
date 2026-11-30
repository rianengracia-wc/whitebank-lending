## MODIFIED Requirements

### Requirement: A rule-set version has a state and only a Published one is used
Every rule-set version SHALL be Draft, In review, Published or Archived. At any moment exactly one Published version per product SHALL be in force: the Published version with the latest effective date that is not after that moment. Only the version in force SHALL be used to decide a new application. A Draft or In review version SHALL change nothing for any application, and a Published version whose effective date is still ahead SHALL change nothing until then. A Published version that a newer one has replaced SHALL be read as Archived (LND-DEC-003, LND-PC-006).

#### Scenario: AC-S9A-03 a draft is not used for a new application
- **GIVEN** v2 is in force and a Draft v3 exists
- **WHEN** a new application is submitted
- **THEN** it is pinned to and decided with v2

#### Scenario: AC-S9A-12 an archived version is still readable
- **GIVEN** v1 was replaced by a newer version
- **WHEN** a credit risk manager reads v1
- **THEN** it is returned with status Archived and its values

### Requirement: A second user approves and publishes
A user other than the maker, holding the credit risk manager or tenant administrator role, SHALL approve an In review version: it becomes Published with its effective date and the checker and time are recorded. Approval SHALL NOT archive anything: the previously Published version reads as Archived only once the new one is in force. The maker SHALL NOT approve their own version; the API enforces this inside the transaction (LND-DEC-003, LND-WF-005, ADR-003 R2).

#### Scenario: AC-S9A-05 the checker publishes and the old version is archived
- **GIVEN** an In review v3 with no effective date, drafted by the credit risk manager, and v2 in force
- **WHEN** the tenant administrator approves v3
- **THEN** v3 is Published and in force with the checker and time recorded, and v2 reads as Archived

#### Scenario: AC-S9A-06 the maker cannot approve their own draft
- **GIVEN** an In review v3 drafted by the credit risk manager
- **WHEN** the same user approves it
- **THEN** the answer is 403 and v3 stays In review

#### Scenario: AC-S9A-07 only an In review version can be published
- **WHEN** a Draft, a Published or an Archived version is approved
- **THEN** each answers 409 and nothing changes

#### Scenario: AC-S9A-07 a version drafted from an older approved version cannot be published
- **GIVEN** v3 and v4 were both drafted from v2 and submitted, and v3 was approved
- **WHEN** the checker approves v4
- **THEN** the answer is 409 saying a new draft is needed, v4 stays In review and v3 stays Published

#### Scenario: AC-S9A-07 simultaneous publishes publish once
- **GIVEN** an In review v3
- **WHEN** two approvals of v3 arrive at the same time
- **THEN** one succeeds, the other answers 409, and exactly one new version is Published

### Requirement: A reviewer sees what changed
Reading a version SHALL show a diff of its bands and authority limits against the latest approved version, which is the version it follows, with approvers named, and a note that changes apply to new applications only (LND-DEC-003, LND-PC-006).

#### Scenario: AC-S9A-04 the diff shows old and new values
- **GIVEN** a Draft that raises the maximum auto-approval amount from 150000.00 to 200000.00
- **WHEN** the checker reads it
- **THEN** the diff lists that field with both values, and the note about new applications is present

## ADDED Requirements

### Requirement: A version can take effect on a chosen date
A maker MAY set an effective date and time on a Draft, or clear it. A value that is not a valid date-time, or is not in the future, SHALL be rejected with 422 and nothing stored. A version with no date SHALL take effect when it is approved. On approval the effective date SHALL be the requested one, or the approval time if the requested one has passed, and it SHALL be later than the effective date of the latest approved version, otherwise 409 and nothing changes. A Published version whose date is ahead SHALL be read as scheduled and not in force, and from its date new applications SHALL be pinned to it. Rolling back to the version in force or to a scheduled one SHALL answer 409 (LND-DEC-003, LND-PC-006).

#### Scenario: AC-S9A-21 a maker sets and clears the effective date
- **GIVEN** a Draft v3
- **WHEN** the maker sets a date next week, reads it, then clears it
- **THEN** the version shows that date and then none

#### Scenario: AC-S9A-21 an invalid or past date is rejected
- **WHEN** a draft is created or edited with a date in the past, a text that is not a date-time, or a number
- **THEN** each answers 422 and nothing is stored

#### Scenario: AC-S9A-22 a scheduled version is not used until its date
- **GIVEN** v3 was approved with an effective date a few seconds ahead
- **WHEN** an application is submitted now and another after that moment
- **THEN** the first is pinned to v2 and the second to v3, and v2 reads as Archived only after the moment

#### Scenario: AC-S9A-23 a date that does not follow the latest approved version is refused
- **GIVEN** v3 approved with a date next week and a v4 drafted from v3 with a date in two days
- **WHEN** the checker approves v4
- **THEN** the answer is 409 and v4 stays In review

#### Scenario: AC-S9A-23 a requested date that has passed becomes the approval time
- **GIVEN** a version whose requested date passes before it is approved
- **WHEN** the checker approves it
- **THEN** it takes effect at the approval time

#### Scenario: AC-S9A-24 a version is read with its date and state
- **GIVEN** v2 in force and v3 scheduled
- **WHEN** a credit risk manager lists the versions
- **THEN** each shows its effective date, v2 shows in force and v3 shows scheduled

#### Scenario: AC-S9A-24 rollback to a scheduled or the in-force version is refused
- **WHEN** a rollback names the version in force or a scheduled version
- **THEN** each answers 409

### Requirement: The change log and the approvers can be read by the rule-set roles
The credit risk manager and tenant administrator SHALL be able to read the change log, oldest first, with who, which version, when and the note for every step, and SHALL be able to read the approvers by name through `GET /rulesets/approvers`. Every other role SHALL get 403 and no token 401 (LND-NFR-011, LND-NFR-009, ADR-003 R1).

#### Scenario: AC-S9A-26 the change log is read in order
- **GIVEN** v3 was drafted, submitted and approved
- **WHEN** the tenant administrator reads the change log
- **THEN** it lists those three steps oldest first, each with actor, version, time and note

#### Scenario: AC-S9A-27 the approvers are read by name
- **WHEN** a credit risk manager reads `GET /rulesets/approvers`
- **THEN** it lists every approver with id and full name, and no other role

#### Scenario: AC-S9A-27 other roles are refused the approvers
- **WHEN** a loan officer, an approver or a request with no token reads `GET /rulesets/approvers`
- **THEN** the answers are 403 and 401
