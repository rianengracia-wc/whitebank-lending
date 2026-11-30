## ADDED Requirements

### Requirement: The API names its environment and refuses to start in production without it
The API SHALL read the setting `APP_ENV`, whose value is `develop` or `staging`. In production mode (`NODE_ENV=production`) a missing or other value SHALL stop the API from starting with a message that names the setting and no value. Outside production mode a missing value SHALL read as `develop`, and an unknown value SHALL still stop the API. The environment name SHALL NOT be added to the health response, which keeps returning only status fields (ADR-003 R1).

#### Scenario: Production without APP_ENV
- **GIVEN** `NODE_ENV` is `production` and `APP_ENV` is not set
- **WHEN** the API is started
- **THEN** it does not start and the message names `APP_ENV`

#### Scenario: An unknown environment name
- **GIVEN** `APP_ENV` is `prod`
- **WHEN** the API is started
- **THEN** it does not start and the message names `APP_ENV` without echoing the value

#### Scenario: Local development needs no setting
- **GIVEN** `NODE_ENV` is not `production` and `APP_ENV` is not set
- **WHEN** the API is started
- **THEN** it starts and its environment is `develop`

#### Scenario: Health still returns only status fields
- **GIVEN** the API runs with `APP_ENV` `staging`
- **WHEN** a client calls `GET /health`, with the database up or down
- **THEN** the body holds exactly `status` and `database`
