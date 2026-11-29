## MODIFIED Requirements

### Requirement: The rule-set version in force is pinned to the application
Each application SHALL store the rule-set version in force at the moment it is created, which is the Published version with the latest effective date that is not after that moment, and SHALL keep it when another version is added, submitted for review, published or takes effect later (LND-PC-006). A version that is Draft, In review or Archived, or Published with an effective date still ahead, SHALL never be pinned to a new application.

#### Scenario: AC-F1-10 the application stores the version in force
- **WHEN** an application is created while rule set v1 is in force
- **THEN** the application shows rule-set version v1

#### Scenario: AC-F1-10 a newer published version does not change an existing application
- **GIVEN** an application pinned to v1
- **WHEN** a rule set v2 is published and in force
- **THEN** the application still shows v1, and a new application is pinned to v2

#### Scenario: AC-S9A-03 a version that is only added is not pinned
- **GIVEN** v1 is in force
- **WHEN** a rule set v2 is added as Draft or In review and a new application is created
- **THEN** the new application is pinned to v1

#### Scenario: AC-S9A-22 a scheduled version is not pinned before its date
- **GIVEN** v1 is in force and v2 is Published with an effective date ahead
- **WHEN** a new application is created before that date
- **THEN** the new application is pinned to v1
