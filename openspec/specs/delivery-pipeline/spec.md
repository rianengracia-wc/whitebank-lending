# delivery-pipeline Specification

## Purpose
Lets a developer or CI check any change with the same lint, test and build commands, run only what a change touches, and prepare the database schema without touching lending logic.

## Requirements

### Requirement: Workspace commands run on a clean checkout
The repository SHALL provide `pnpm lint`, `pnpm test` and `pnpm build` at its root, and each SHALL succeed on a clean checkout after dependencies are installed.

#### Scenario: Clean checkout passes
- **GIVEN** a clean checkout with dependencies installed
- **WHEN** a developer runs `pnpm lint`, `pnpm test` and `pnpm build`
- **THEN** each command exits successfully

#### Scenario: A failing check is visible
- **GIVEN** a source file that violates the lint rules
- **WHEN** a developer runs `pnpm lint`
- **THEN** the command exits with a failure that names the file

### Requirement: CI checks every pull request
CI SHALL run lint, test and build on every pull request into `develop` or `main`, and SHALL report a failing step as a failed check on that pull request.

#### Scenario: Pull request is checked
- **WHEN** a pull request is opened into `develop`
- **THEN** CI runs lint, test and build and reports each result on the pull request

#### Scenario: Failure is reported
- **GIVEN** a pull request whose tests fail
- **WHEN** CI finishes
- **THEN** the pull request shows a failed check

### Requirement: CI runs only the packages a change touches
CI SHALL run jobs only for the packages affected by a pull request, including packages that depend on a changed package.

#### Scenario: UI-only change
- **GIVEN** a pull request that changes only files in the backoffice app
- **WHEN** CI runs
- **THEN** the API's jobs are skipped and the backoffice's jobs run

#### Scenario: Shared package change
- **GIVEN** a pull request that changes a shared package used by both apps
- **WHEN** CI runs
- **THEN** the jobs of both apps run

### Requirement: Tests that need a database get one in CI
CI SHALL provide a PostgreSQL instance to tests that need a database, so the health check against a real database can pass.

#### Scenario: Database-backed test in CI
- **WHEN** CI runs the API's tests
- **THEN** the health test that needs a reachable database passes against the provided instance

### Requirement: Database migrations run from a script
The repository SHALL provide scripts to run, revert and generate database migrations, and running them with an empty migration set SHALL succeed and change nothing. The revert script SHALL refuse to run unless the environment explicitly allows it.

#### Scenario: Empty migration set
- **GIVEN** a reachable database with no pending migrations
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

### Requirement: Type errors are caught on their own
The repository SHALL provide `pnpm typecheck` at its root, covering source and test files in every package, and CI SHALL run it on every pull request.

#### Scenario: A type error is visible
- **GIVEN** a source or test file with a type error
- **WHEN** a developer runs `pnpm typecheck`
- **THEN** the command exits with a failure that names the file and the error
