## ADDED Requirements

### Requirement: Virus scanning and document storage are reached only through ports
Feature modules SHALL reach virus scanning and the document store only through the virus-scan port and the document-storage port in `packages/contracts`. The scan port has a deterministic SIMULATED adapter (a file containing the EICAR test string is infected, any other is clean) whose results carry `simulated: true`, with a `virus_scan` failure switch (outage, timeout, malformed) changeable only through the dev-only simulator endpoint, like the other adapters (ADR-002 R3, R5); the storage port has a database adapter. A scan call SHALL go through the integration service (timeout and bounded retry, ADR-006), and a result that is not clean or not well formed SHALL never lead to a stored document.

#### Scenario: AC-S5A-06 the scan port result is labelled simulated
- **GIVEN** the simulated scan adapter
- **WHEN** it scans a clean file and a file containing the EICAR test string
- **THEN** it returns clean and infected, and both results carry `simulated: true`

#### Scenario: AC-S5A-11 the storage port never overwrites
- **GIVEN** the database storage adapter holding an object
- **WHEN** a put is made again for the same case and type
- **THEN** it returns a new storage key, and the first object is unchanged

#### Scenario: AC-S5A-07 the scan switch is set only through the dev endpoint
- **GIVEN** demo mode is on
- **WHEN** the demo operator sets `virus_scan` to outage, timeout or malformed, and anyone else, or a call with demo mode off, tries the same
- **THEN** the demo operator's call succeeds and shows in `GET /dev/simulators`, the others are refused, and the three existing switches are unchanged

#### Scenario: AC-S5A-07 the scan call is bounded and fails closed
- **GIVEN** the `virus_scan` switch is set to outage, timeout or malformed
- **WHEN** an upload calls it through the integration service
- **THEN** it is attempted the configured number of times and the upload ends in a port-unavailable error with nothing stored
