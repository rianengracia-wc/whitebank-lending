# ruleset-publishing Specification

## Purpose
Rule-set versions are drafted, reviewed and published under maker-checker, with rollback. Only the Published version decides new applications, so in-flight applications and decision replays keep the version they were pinned to. Covers the bands and approver authority limits; effective dates and other configuration types are not built.
## Requirements
### Requirement: A rule-set version has a state and only a Published one is used
Every rule-set version SHALL be Draft, In review, Published or Archived, and exactly one version per product SHALL be Published. Only the Published version SHALL be used to decide a new application. A Draft or In review version SHALL change nothing for any application (LND-DEC-003, LND-PC-005).

#### Scenario: AC-S9A-03 a draft is not used for a new application
- **GIVEN** v2 is Published and a Draft v3 exists
- **WHEN** a new application is submitted
- **THEN** it is pinned to and decided with v2

#### Scenario: AC-S9A-12 an archived version is still readable
- **GIVEN** v1 was archived by a publish
- **WHEN** a credit risk manager reads v1
- **THEN** it is returned with status Archived and its values

### Requirement: A maker drafts a change to the bands and authority limits
A credit risk manager or tenant administrator SHALL create a Draft from the Published version with the next version number and be recorded as its maker. A Draft SHALL change only the decision bands and the approver authority limits; every other part SHALL be copied unchanged. Invalid values SHALL be rejected and nothing stored (LND-DEC-003, LND-PC-005, P1).

#### Scenario: AC-S9A-01 a draft starts from the published version
- **GIVEN** v2 is Published
- **WHEN** the credit risk manager creates a draft
- **THEN** version v3 exists with status Draft and the maker recorded, and v2 is unchanged

#### Scenario: AC-S9A-02 only bands and limits can change
- **WHEN** a draft body also carries knockouts, a scorecard or reason codes
- **THEN** the request is rejected with 422 and nothing is stored

#### Scenario: AC-S9A-02 invalid band or limit values are rejected
- **WHEN** a draft sets approve minimum 590 with refer minimum 600, a limit of -1.00, or a limit of 1000000.555
- **THEN** each is rejected with 422 and no version is created or changed

#### Scenario: AC-S9A-02 an empty set of authority limits is rejected
- **WHEN** a draft sets no authority limits at all
- **THEN** it is rejected with 422, because no approver could then approve a case

#### Scenario: AC-S9A-02 a limit for someone who is not an approver is rejected
- **WHEN** a draft sets an authority limit for the loan officer
- **THEN** it is rejected with 422

### Requirement: The maker submits a draft for review
Only the maker SHALL submit their Draft; it becomes In review and SHALL no longer be editable. A user other than the maker MAY reject an In review version with a reason, which returns it to Draft with the reason shown; the maker SHALL NOT reject their own version (LND-PC-005, ADR-003 R2).

#### Scenario: AC-S9A-03 submit locks the draft
- **GIVEN** a Draft made by the credit risk manager
- **WHEN** the maker submits it and then tries to edit it
- **THEN** the status is In review and the edit answers 409

#### Scenario: AC-S9A-03 only the maker submits
- **WHEN** another rule-set user submits that Draft
- **THEN** the answer is 403 and the status stays Draft

#### Scenario: AC-S9A-08 the maker cannot reject their own version
- **GIVEN** an In review version drafted by the credit risk manager
- **WHEN** the same user rejects it
- **THEN** the answer is 403 and the version stays In review

#### Scenario: AC-S9A-08 a rejection returns the version to draft with a reason
- **GIVEN** an In review version
- **WHEN** the checker rejects it with the reason "limit too high"
- **THEN** the status is Draft and the reason is shown, and a rejection without a reason answers 422

### Requirement: A second user approves and publishes
A user other than the maker, holding the credit risk manager or tenant administrator role, SHALL approve and publish an In review version: it becomes Published, the previously Published version becomes Archived, and the checker and time are recorded. The maker SHALL NOT approve their own version; the API enforces this inside the transaction (LND-DEC-003, LND-WF-005, ADR-003 R2).

#### Scenario: AC-S9A-05 the checker publishes and the old version is archived
- **GIVEN** an In review v3 drafted by the credit risk manager and Published v2
- **WHEN** the tenant administrator approves v3
- **THEN** v3 is Published with the checker and time recorded and v2 is Archived

#### Scenario: AC-S9A-06 the maker cannot approve their own draft
- **GIVEN** an In review v3 drafted by the credit risk manager
- **WHEN** the same user approves it
- **THEN** the answer is 403 and v3 stays In review

#### Scenario: AC-S9A-07 only an In review version can be published
- **WHEN** a Draft, a Published or an Archived version is approved
- **THEN** each answers 409 and nothing changes

#### Scenario: AC-S9A-07 a version drafted from an older Published version cannot be published
- **GIVEN** v3 and v4 were both drafted from Published v2 and submitted, and v3 was published
- **WHEN** the checker approves v4
- **THEN** the answer is 409 saying a new draft is needed, v4 stays In review and v3 stays Published

#### Scenario: AC-S9A-07 simultaneous publishes publish once
- **GIVEN** an In review v3
- **WHEN** two approvals of v3 arrive at the same time
- **THEN** one succeeds, the other answers 409, and exactly one version is Published

### Requirement: Applications keep the version they were pinned to
Publishing SHALL apply to applications submitted afterwards only. An application submitted earlier SHALL keep using its pinned version for its recommendation, approval authority and booking, and replaying its decision SHALL still match the stored record. Publishing SHALL NOT edit or delete any earlier version (LND-PC-006, LND-NFR-011).

#### Scenario: AC-S9A-10 a new application is decided with the new version
- **GIVEN** v3 was just published
- **WHEN** a new application is submitted
- **THEN** it is pinned to v3 and its decision record names v3

#### Scenario: AC-S9A-11 an earlier application keeps its version
- **GIVEN** a Referred application pinned to v2, and a later publish of v3 with a lower authority limit for Rina
- **WHEN** the approver approves the application
- **THEN** the limit of v2 applies, and replaying its decision matches the stored record

#### Scenario: AC-S9A-12 a version that left Draft cannot be changed or deleted
- **GIVEN** a version that is In review, Published or Archived
- **WHEN** its bands, limits or version number are changed, or the version is deleted, directly in the database
- **THEN** the database refuses, while a change of its status is still allowed

#### Scenario: AC-S9A-20 replay and the decision record are unchanged
- **WHEN** a decision made under an Archived version is replayed
- **THEN** it is recomputed with that version, matches the stored record, and writes nothing

### Requirement: Rollback creates a new draft that is reviewed like any other
Rolling back to an earlier version SHALL create a new Draft with the next version number holding that version's bands and authority limits, which then follows submit, review and publish with a different checker. No existing version SHALL be edited (LND-PC-005).

#### Scenario: AC-S9A-13 rollback creates a draft, not a publish
- **GIVEN** v3 Published and v2 Archived
- **WHEN** the credit risk manager rolls back to v2
- **THEN** a new Draft v4 exists with the values of v2, and v3 is still Published

#### Scenario: AC-S9A-13 the rollback needs a different checker
- **GIVEN** the Draft v4 made by the credit risk manager
- **WHEN** the same user submits and approves it
- **THEN** the approval answers 403, and the tenant administrator can publish it

#### Scenario: AC-S9A-14 new applications use the restored values
- **GIVEN** v4 was published as a rollback to v2, and an application decided in between under v3
- **WHEN** a new application is submitted
- **THEN** it is decided with the values of v2 under version v4, and the in-between application still shows v3

#### Scenario: AC-S9A-15 rollback to an unknown or the published version is refused
- **WHEN** a rollback names an unknown version, or the version that is Published
- **THEN** the answers are 404 and 409

### Requirement: A reviewer sees what changed
Reading a version SHALL show a diff of its bands and authority limits against the Published version, and a note that changes apply to new applications only (LND-PC-005, LND-PC-006).

#### Scenario: AC-S9A-04 the diff shows old and new values
- **GIVEN** a Draft that raises the maximum auto-approval amount from 150000.00 to 200000.00
- **WHEN** the checker reads it
- **THEN** the diff lists that field with both values, and the note about new applications is present

### Requirement: Every change is logged and only the two rule-set roles use these routes
Each draft, edit, submit, reject, publish and rollback SHALL be appended to a change log with actor, time and version, and the log SHALL have no update or delete path. Every rule-set route SHALL answer 401 without a token and 403 to every role other than credit risk manager and tenant administrator (LND-NFR-011, LND-NFR-009, ADR-003 R1).

#### Scenario: AC-S9A-09 the log lists each step in order
- **GIVEN** v3 was drafted, submitted, rejected, submitted again and published
- **WHEN** the change log is read
- **THEN** it lists those five steps with actor, time and version, oldest first

#### Scenario: AC-S9A-16 other roles are refused on every rule-set route
- **WHEN** a loan officer, approver, loan ops, supervisor, Compliance or the demo operator calls each rule-set route, and a call is made with no token
- **THEN** the answers are 403 and 401, and nothing changes

#### Scenario: AC-S9A-19 F1, F2 and F6 are unchanged
- **GIVEN** no draft has been published
- **WHEN** the F1, F2 and F6 acceptance tests run
- **THEN** they pass with no change to their expectations (only the set-up of the two AC-F1-10 tests that insert a rule set changed)

