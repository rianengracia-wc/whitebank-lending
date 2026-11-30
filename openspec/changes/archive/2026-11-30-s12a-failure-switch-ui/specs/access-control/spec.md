## ADDED Requirements

### Requirement: The console proxy forwards the two simulator routes and nothing near them
The staff console's proxy SHALL forward `GET dev/simulators` and `PUT dev/simulators/<name>` to the API, and SHALL refuse every other method and path under `dev/simulators` (a GET with a name, a PUT without one or with a further segment, POST, DELETE) with 404 or 405 without reaching the API. The API keeps the decision: only the demo operator and only in demo mode (ADR-003 R1, A40, A23).

#### Scenario: AC-S12A-08 the two routes pass
- **WHEN** the proxy receives `GET dev/simulators` and `PUT dev/simulators/core`
- **THEN** both reach the API with the session's token and the answer passes through unchanged

#### Scenario: AC-S12A-08 a cross-site change is refused
- **WHEN** the proxy receives `PUT dev/simulators/core` with an `Origin` that is not its own
- **THEN** it answers 403 and the API is not called

#### Scenario: AC-S12A-08 near misses are refused at the proxy
- **WHEN** the proxy receives `GET dev/simulators/core`, `PUT dev/simulators`, `PUT dev/simulators/core/x`, `POST dev/simulators/core` or `DELETE dev/simulators/core`
- **THEN** each is answered 404 or 405 and the API is not called
