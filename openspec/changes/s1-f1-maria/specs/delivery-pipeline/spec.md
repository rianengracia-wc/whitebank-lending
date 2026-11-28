## MODIFIED Requirements

### Requirement: Database migrations run from a script
The repository SHALL provide scripts to run, revert and generate database migrations, and running them with an empty migration set SHALL succeed and change nothing. The revert script SHALL refuse to run unless the environment explicitly allows it.

#### Scenario: Empty migration set
- **GIVEN** a reachable, empty database and no migrations defined
- **WHEN** a developer runs the migration script
- **THEN** it exits successfully and reports that there is nothing to apply

#### Scenario: Database unreachable
- **GIVEN** the database cannot be reached
- **WHEN** a developer runs the migration script
- **THEN** it exits with a failure and a message saying the database could not be reached

#### Scenario: Revert needs explicit permission
- **GIVEN** the environment does not explicitly allow reverting migrations
- **WHEN** a developer runs the revert script
- **THEN** it exits with a failure and a message naming the setting that allows it, and changes nothing; the run and generate scripts are unaffected
