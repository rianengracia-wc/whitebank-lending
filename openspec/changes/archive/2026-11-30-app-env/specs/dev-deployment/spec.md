## MODIFIED Requirements

### Requirement: Deploying does not change application behaviour
Apart from the seeders table and the seed runner, the change that introduced deployment (s4b-deployment) SHALL NOT alter any API route, screen, response or rule. The only source files it may touch are the seed (`packages/base/src/seed.ts`), its test helper, the new migration, the seed script's output line and the README section about the seed. Later changes are bound by their own specs and are not limited to those files.

#### Scenario: Only the seed changes
- **WHEN** the diff of the s4b-deployment change against `develop` is listed
- **THEN** the only paths under `apps/` and `packages/` are the new migration, `packages/base/src/seed.ts`, `packages/base/src/seed.spec.ts`, `packages/base/src/schema.spec.ts`, `packages/base/src/test-support/index.ts`, `apps/api/src/seed.ts` and `apps/api/README.md`, and the existing test suites pass

## ADDED Requirements

### Requirement: The deploy configuration is organised per environment and every environment names itself
`render.yaml` SHALL define each environment as its own block holding that environment's database, API service, branch and settings, so that adding an environment adds a block and moves nothing in the others. Every service of an environment SHALL set `APP_ENV` to the environment's own name, and the static deploy check SHALL fail naming the environment when one does not. Comment lines in `render.yaml` SHALL NOT count as settings.

#### Scenario: The develop environment is defined and names itself
- **WHEN** the static deploy check reads `render.yaml`
- **THEN** it finds the environment `develop` with the existing database and API service, `APP_ENV` set to `develop`, and no problem

#### Scenario: An environment without APP_ENV fails the check
- **GIVEN** an environment block in `render.yaml` that does not set `APP_ENV`
- **WHEN** the static deploy check runs
- **THEN** it fails and names that environment

#### Scenario: An environment naming another environment fails the check
- **GIVEN** the `staging` block sets `APP_ENV` to `develop`
- **WHEN** the static deploy check runs
- **THEN** it fails and names the environment and the mismatch

#### Scenario: Every service names the environment, and comments do not count
- **GIVEN** an environment block with two services where only the first sets `APP_ENV`, or where `APP_ENV` appears only in a comment
- **WHEN** the static deploy check runs
- **THEN** it fails and names the environment

### Requirement: The Vercel build filter and the runbook follow the defined environments
The Vercel build filter SHALL build the branches of the defined environments (`develop` and `staging`) and skip every other branch. The runbook SHALL list each environment with its branch, API address, console address and database, and SHALL give the steps to add an environment, including the Vercel dashboard settings.

#### Scenario: Only the environment branches build on Vercel
- **GIVEN** the Vercel build filter
- **WHEN** a commit on `develop` or `staging` changes the console or what it depends on
- **THEN** a build is made, and a commit on any other branch makes none

#### Scenario: The runbook explains how to add an environment
- **WHEN** a developer reads the runbook
- **THEN** it has a table of the environments and a recipe for adding one that names the `render.yaml` block, `APP_ENV`, the Vercel branch and the Vercel variables `API_BASE_URL` and `APP_ENV`
