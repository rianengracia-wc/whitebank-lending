## ADDED Requirements

### Requirement: CI dry-runs the deploy-time migration and seed
CI SHALL, on every pull request into `develop` or `main`, run the compiled migration and seed entrypoints the way the deployed start command does (production mode, demo seed allowed) against a database that no test uses, and SHALL fail the pull request when either fails. It SHALL then run both a second time and fail the pull request unless the second run reports nothing to apply.

#### Scenario: Migrations and seed succeed on a fresh database
- **GIVEN** a pull request and an empty database
- **WHEN** CI runs the deploy dry run
- **THEN** the migration and the seed exit successfully and the step passes

#### Scenario: A broken migration fails the pull request
- **GIVEN** a pull request whose migration fails on an empty database
- **WHEN** CI runs the deploy dry run
- **THEN** the step fails and the pull request shows a failed check

#### Scenario: A broken seeder fails the pull request
- **GIVEN** a pull request whose seeder fails on a migrated database
- **WHEN** CI runs the deploy dry run
- **THEN** the step fails and the pull request shows a failed check

#### Scenario: A second run changes nothing
- **GIVEN** a database the dry run has already migrated and seeded
- **WHEN** CI runs the migration and the seed again
- **THEN** both report nothing to apply, and a run that applies or seeds anything fails the step

#### Scenario: Tests are unaffected
- **WHEN** CI runs the dry run and then the test tasks
- **THEN** the tests run against their own database, which the dry run never touched
