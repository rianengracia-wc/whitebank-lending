# ruleset-publishing Specification

## Purpose
Rule-set versions are drafted, reviewed and published under maker-checker with an effective date, and can be rolled back. Only the Published version in force decides new applications, so in-flight applications and decision replays keep the version they were pinned to. Covers the bands and approver authority limits, the change log and the approvers read; other configuration types are not versioned (LND-PC-005 is deferred).
## Requirements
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
Reading a version SHALL show a diff of its bands and authority limits against the latest approved version, which is the version it follows, with approvers named, and a note that changes apply to new applications only (LND-DEC-003, LND-PC-006).

#### Scenario: AC-S9A-04 the diff shows old and new values
- **GIVEN** a Draft that raises the maximum auto-approval amount from 150000.00 to 200000.00
- **WHEN** the checker reads it
- **THEN** the diff lists that field with both values, and the note about new applications is present

### Requirement: Every change is logged and only the two rule-set roles use these routes
Each draft, edit, submit, reject, publish, rollback and test run SHALL be appended to a change log with actor, time and version, and the log SHALL have no update or delete path. Every rule-set route SHALL answer 401 without a token and 403 to every role other than credit risk manager and tenant administrator (LND-NFR-011, LND-NFR-009, ADR-003 R1). A test run is described in `decision-test-harness`.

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
The credit risk manager and tenant administrator SHALL be able to read the change log, oldest first, with who, which version, when and the note for every step (a test run included), and SHALL be able to read the approvers by name through `GET /rulesets/approvers`. Every other role SHALL get 403 and no token 401 (LND-NFR-011, LND-NFR-009, ADR-003 R1).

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
