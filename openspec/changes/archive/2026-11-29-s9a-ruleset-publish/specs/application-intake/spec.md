## MODIFIED Requirements

### Requirement: The rule-set version in force is pinned to the application
Each application SHALL store the Published rule-set version in force when it is created and SHALL keep it when another version is added, submitted for review or published later (LND-PC-006). A version that is Draft, In review or Archived SHALL never be pinned to a new application.

#### Scenario: AC-F1-10 the application stores the version in force
- **WHEN** an application is created while rule set v1 is Published
- **THEN** the application shows rule-set version v1

#### Scenario: AC-F1-10 a newer published version does not change an existing application
- **GIVEN** an application pinned to v1
- **WHEN** a rule set v2 is published
- **THEN** the application still shows v1, and a new application is pinned to v2

#### Scenario: AC-S9A-03 a version that is only added is not pinned
- **GIVEN** v1 is Published
- **WHEN** a rule set v2 is added as Draft or In review and a new application is created
- **THEN** the new application is pinned to v1
