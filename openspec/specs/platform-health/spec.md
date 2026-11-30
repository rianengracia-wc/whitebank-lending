# platform-health Specification

## Purpose
Lets operators and CI tell whether the API and its database are up, and gives every request a traceable id and a structured log line that never carries personal data or secrets.

## Requirements

### Requirement: Health endpoint reports API and database status
The API SHALL answer `GET /health` with a JSON body stating its own status and the database status, and SHALL use the HTTP status code to signal health.

#### Scenario: Everything is up
- **GIVEN** the API is running and the database is reachable
- **WHEN** a client calls `GET /health`
- **THEN** the response is 200 with `status` "ok" and `database` "up"

#### Scenario: Database is unreachable
- **GIVEN** the API is running and the database cannot be reached
- **WHEN** a client calls `GET /health`
- **THEN** the response is 503 with `status` "degraded" and `database` "down", and the API keeps serving requests

#### Scenario: Database is down when the API starts
- **GIVEN** the database cannot be reached
- **WHEN** the API is started
- **THEN** the API starts and `GET /health` reports `database` "down"

### Requirement: Health endpoint is open and discloses nothing sensitive
The health endpoint SHALL be reachable without credentials and SHALL NOT expose connection strings, credentials, hostnames or any personal data.

#### Scenario: Unauthenticated probe
- **GIVEN** a request with no credentials
- **WHEN** it calls `GET /health`
- **THEN** it receives the health response, not 401 or 403

#### Scenario: No configuration leaks
- **GIVEN** the database is down and its connection error mentions the connection string
- **WHEN** a client calls `GET /health`
- **THEN** the response body contains only the status fields and no connection details

### Requirement: Every request carries a request id
The API SHALL return an `X-Request-Id` header on every response. It SHALL reuse a well-formed id sent by the caller and generate a new one otherwise.

#### Scenario: Id generated
- **WHEN** a client calls any endpoint without an `X-Request-Id` header
- **THEN** the response carries a newly generated `X-Request-Id`

#### Scenario: Id propagated
- **WHEN** a client calls any endpoint with a well-formed `X-Request-Id` header
- **THEN** the response carries the same `X-Request-Id`

#### Scenario: Malformed id replaced
- **WHEN** a client sends an `X-Request-Id` that is empty or longer than 128 characters
- **THEN** the response carries a newly generated id instead

### Requirement: Requests are logged as structured JSON without sensitive data
The API SHALL write one structured JSON log line per request containing the request id, method, route pattern (for example `/applications/:id`) instead of the raw path, status code and duration, and SHALL NOT log request bodies, authorization headers, tokens or personal data.

#### Scenario: Log line content
- **WHEN** a client calls `GET /applications/123`
- **THEN** one JSON log line is written with the request id, method, route pattern `/applications/:id`, status code and duration, and the id 123 appears nowhere in it

#### Scenario: Secrets stay out of logs
- **WHEN** a client calls any endpoint with an `Authorization` header and a request body
- **THEN** no log line contains the header value or any part of the body

### Requirement: Configuration comes from the environment and fails fast
The API SHALL read its database connection and its token signing secret from environment configuration and SHALL refuse to start, with a message naming the missing setting, when a required setting is absent.

#### Scenario: Missing setting
- **GIVEN** the database connection setting is not defined
- **WHEN** the API is started
- **THEN** it exits with an error that names the missing setting and does not start listening

#### Scenario: Missing token signing secret
- **GIVEN** the token signing secret setting is not defined
- **WHEN** the API is started
- **THEN** it exits with an error that names that setting and does not start listening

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
