# decision-test-harness Specification

## Purpose
A credit risk manager or tenant administrator can run any rule-set version over the stored inputs of every decided application, and see how each decision would change against the stored decision and against the live version, before approving. A run reads only: it changes no decision record, calls no external service and is recorded in the rule-set change log (LND-DEC-004).
## Requirements
### Requirement: A rule-set version is run over stored historical decisions
A credit risk manager or tenant administrator SHALL be able to run any rule-set version (Draft, In review, Published or Archived) over the stored inputs of every decided application of its product. The run SHALL use the inputs stored with each decision record and the same decision logic the replay uses, with the tested version's values. It SHALL call no external service and SHALL write no decision record, application, check result or case-history row, so every decision record is unchanged by a run. The response SHALL be labelled simulated (LND-DEC-004, LND-NFR-011).

#### Scenario: AC-S9B-01 a draft is run over past applications
- **GIVEN** decided applications exist and a Draft v3 exists
- **WHEN** the credit risk manager runs v3
- **THEN** one row per decided application is returned with the application, applicant, stored version, stored outcome, score, band and reason codes, and the same four from v3

#### Scenario: AC-S9B-03 a run changes nothing
- **GIVEN** the decision records, applications, check results and case history are read before a run
- **WHEN** a version is run
- **THEN** no port was called and every one of those tables is identical afterwards

#### Scenario: AC-S9B-05 an unknown version is refused
- **GIVEN** no rule-set version has a given id
- **WHEN** that id is run
- **THEN** the response is 404 and no change-log row is written

### Requirement: Each result is compared with the live version and with the stored decision
The live version (the Published version in force) SHALL be run over the same stored inputs. Each row SHALL show the stored, live and tested outcome, score, band and reason codes, and SHALL be compared twice, against the stored decision record and against the live version. A comparison SHALL differ when the outcome, the score, the band or the set of reason codes differs, and SHALL list what changed: outcome from and to, score from and to, reason codes added and removed. The summary SHALL count applications tested and not run, and for each comparison the unchanged and changed rows and each outcome change. A decision record whose inputs cannot be run SHALL be listed as not run with a reason and SHALL NOT fail the run (LND-DEC-004).

#### Scenario: AC-S9B-02 differences are listed
- **GIVEN** a draft that raises the approve minimum above one auto-approved application's score
- **WHEN** the draft is run
- **THEN** that row is changed with outcome auto-approve to refer, and the summary counts one auto-approve to refer change

#### Scenario: AC-S9B-04 an unrunnable record is listed
- **GIVEN** a decision record whose inputs lack a required part
- **WHEN** a version is run
- **THEN** that row is not run with a reason, the other rows and the counts are returned, and the response is 200

#### Scenario: AC-S9B-02 an older pinned version is not blamed on the draft
- **GIVEN** a record pinned to v1, v2 in force, and a Draft v3 with the same bands as v2
- **WHEN** v3 is run
- **THEN** that row differs from its stored decision when v1 and v3 decide differently, and does not differ from the live version

#### Scenario: AC-S9B-06 the pinned version shows no difference
- **GIVEN** a record pinned to v2 and v2 in force
- **WHEN** v2 is run
- **THEN** that record shows no difference against its stored decision and none against the live version

#### Scenario: AC-S9B-06 a band change moves only the applications in the moved range
- **GIVEN** a draft that changes only the approve minimum
- **WHEN** it is run
- **THEN** exactly the applications whose score lies between the old and the new minimum are changed

#### Scenario: AC-S9B-10 the seeded demo shows Maria moving
- **GIVEN** the seeded F1, F2 and F6 applications and a draft with the approve minimum above Maria's stored score
- **WHEN** the draft is run
- **THEN** Maria's application moves from auto-approve to refer, and every other seeded decision is unchanged unless its score is in the moved range

### Requirement: Every run is recorded in the rule-set change log
Each run SHALL add one entry to the append-only rule-set change log with action test run, actor, time, version and a note carrying the tested, changed and not-run counts, readable through the existing change-log read by the two rule-set roles. Result rows SHALL NOT be stored (LND-NFR-011).

#### Scenario: AC-S9B-07 a run is logged
- **GIVEN** a rule-set version exists
- **WHEN** it is run
- **THEN** the change log gains a test run entry with the actor, version and counts, and no earlier entry is changed or removed

### Requirement: Only the two rule-set roles may run the harness
The run route SHALL return 401 without a token and 403 for every role other than credit risk manager and tenant administrator. Either of the two roles SHALL be allowed, the maker on their own draft and the checker on a version in review (LND-NFR-009, ADR-003).

#### Scenario: AC-S9B-08 other roles are refused
- **GIVEN** a rule-set version exists
- **WHEN** a loan officer, approver, loan ops, supervisor, compliance or demo operator user runs a version
- **THEN** each gets 403, and a request with no token gets 401

#### Scenario: AC-S9B-08 both rule-set roles may run
- **GIVEN** a Draft by the maker that was then submitted for review
- **WHEN** the maker runs it as a Draft and the checker runs it In review
- **THEN** both succeed

### Requirement: The review screen shows the test result before approval
The rule-set review screen SHALL offer a panel "Test against past applications", labelled simulated, with a Run test action for the selected version and SHALL show the summary counts, a table of the differing applications with their outcome and reason-code changes, and an empty state when nothing differs. A checker SHALL see it on an In review version alongside the approve and reject actions. The screen SHALL only render: the run goes through the shared queries and resources, layout decisions are pure functions, the API refusal message is shown, and it SHALL work at phone and desktop widths (LND-DEC-004, PRD 7.9).

#### Scenario: AC-S9B-09 the checker sees differences before approving
- **GIVEN** a version In review that changes two applications
- **WHEN** the checker opens it and runs the test
- **THEN** the summary and the two differing rows are shown above or beside the approve and reject actions, labelled simulated

#### Scenario: AC-S9B-09 nothing differs
- **GIVEN** a version that changes no decision
- **WHEN** it is run
- **THEN** the screen shows an empty state that says so, with the tested count

#### Scenario: AC-S9B-09 the API refuses
- **GIVEN** the service refuses the run
- **WHEN** the user presses Run test
- **THEN** the screen shows the API message and no result
