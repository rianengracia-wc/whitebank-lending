## MODIFIED Requirements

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
