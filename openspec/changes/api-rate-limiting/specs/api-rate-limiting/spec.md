## ADDED Requirements

### Requirement: Every route is rate limited per client
The API SHALL limit the requests each client IP address may make in a time window on every route, and SHALL answer a request over the limit with status 429 and `application/problem+json` whose `detail` is readable. The limit and window SHALL be configurable and SHALL default to 600 requests per 60 seconds.

#### Scenario: AC-RL-01 a client over the limit is refused
- **GIVEN** a limit of N requests per window
- **WHEN** one client sends N plus 1 requests in the window
- **THEN** the last one is answered 429 problem+json with the detail "Too many requests. Wait a minute and try again."

#### Scenario: AC-RL-02 the window resets
- **GIVEN** a client that was refused with 429
- **WHEN** the window has passed
- **THEN** its next request is served

### Requirement: Sign-in is limited per username
The API SHALL allow at most 10 sign-in attempts per 60 seconds for each combination of client IP and username, successful or not, and SHALL answer the next attempt 429. The count for one username SHALL NOT affect sign-in for another.

#### Scenario: AC-RL-03 repeated attempts for one username are refused
- **WHEN** one client sends 11 sign-in requests for the same username within 60 seconds
- **THEN** the eleventh is answered 429

#### Scenario: AC-RL-04 another username is not blocked
- **GIVEN** the attempts for one username have reached the limit
- **WHEN** the same client signs in as a different user
- **THEN** that request is processed normally

### Requirement: The limits are configurable
The limits SHALL be read from `THROTTLE_LIMIT` and `THROTTLE_TTL_MS` at start-up. An invalid value SHALL stop the API from starting, naming the setting.

#### Scenario: AC-RL-05 defaults and invalid values
- **WHEN** the settings are read with neither variable set
- **THEN** the limit is 600 and the window 60000 ms
- **WHEN** `THROTTLE_LIMIT` is 0 or not a number
- **THEN** loading the configuration fails naming `THROTTLE_LIMIT`
