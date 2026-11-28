## MODIFIED Requirements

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