# business-calendar Specification

## Purpose
TBD - created by archiving change s9c-holiday-calendars. Update Purpose after archive.
## Requirements
### Requirement: The tenant has a seeded holiday calendar that any staff role can read
The system SHALL keep a holiday calendar per tenant as versioned, append-only rows (`tenant_id`, version, ISO date, name, kind `regular` or `special_non_working`), seeded with the Philippine national holidays for 2026 and 2027 and labelled simulated (an illustrative list, not an official proclamation). `GET /holiday-calendar` SHALL return the caller's tenant calendar at its highest active version: `version`, `timeZone` (the tenant setting, `Asia/Manila`), `simulated: true` and the holidays sorted by date, never another tenant's rows or a lower version. Any signed-in role SHALL be able to read it; there SHALL be no write route, and a row in force SHALL never be updated or deleted (LND-PLT-005).

#### Scenario: AC-HOL-01 the calendar lists the seeded holidays
- **GIVEN** the seeded database
- **WHEN** a signed-in user reads `GET /holiday-calendar`
- **THEN** the body has `simulated: true`, the time zone `Asia/Manila`, 2026 and 2027 holidays sorted by date, and includes 2026-11-30 Bonifacio Day and 2026-12-25 Christmas Day as regular and 2026-12-24 Christmas Eve as special non-working

#### Scenario: AC-HOL-02 the calendar is the tenant's own, at its highest version
- **GIVEN** a version 2 of the calendar for the tenant, and a calendar row of another tenant
- **WHEN** a signed-in user reads the calendar
- **THEN** only the tenant's version 2 holidays are returned

#### Scenario: AC-HOL-03 holiday rows cannot be changed
- **WHEN** an UPDATE or a DELETE is run on a holiday row
- **THEN** the database rejects it and the row is unchanged

#### Scenario: AC-HOL-04 every role reads, nobody writes
- **WHEN** each role reads the calendar, and a request with no token reads it
- **THEN** each role gets 200 and the request with no token gets 401
- **AND WHEN** POST, PUT, PATCH and DELETE are sent to the route
- **THEN** each is refused and no holiday row changes

### Requirement: Business time skips weekends and holidays in the tenant time zone
The system SHALL treat a calendar day in the tenant time zone as a business day unless it is a Saturday, a Sunday or a holiday of the calendar; a holiday on a weekend SHALL not count twice. Business time between two instants SHALL be the elapsed time that falls on business days. One business day SHALL be 24 hours of business time. The due instant of a target of business time from a start SHALL be the first instant at which the business time since the start reaches the target. An end before the start or equal to it SHALL give 0, a start on a non-business day SHALL count from the next business day, and a date outside the calendar's years SHALL use weekends only. These rules SHALL be one shared implementation, used by the API and by the screens (LND-PLT-005).

#### Scenario: AC-HOL-05 weekends and holidays are not business days
- **GIVEN** the seeded calendar
- **WHEN** Saturday 2026-11-28, Sunday 2026-11-29, Monday 2026-11-30 (Bonifacio Day) and Tuesday 2026-12-01 are checked, and a holiday that falls on a Sunday
- **THEN** the first three are not business days, Tuesday is one, and the Sunday holiday is one non-business day, not two

#### Scenario: AC-HOL-06 business time skips the non-business days
- **GIVEN** the seeded calendar
- **WHEN** the business time is taken from Friday 2026-11-27 17:00 to Tuesday 2026-12-01 09:00 Manila, and from Friday 2026-11-20 17:00 to Monday 2026-11-23 09:00
- **THEN** the first is 16 h (Saturday, Sunday and the Monday holiday skipped) and the second is 16 h (57 600 s), whereas Friday 17:00 to a Tuesday 09:00 over an ordinary Monday is 40 h

#### Scenario: AC-HOL-07 instants are read in the tenant time zone
- **WHEN** the business time is taken for one hour from 2026-11-27T17:00:00Z (Saturday 01:00 in Manila)
- **THEN** it is 0, because that hour falls on a Saturday in Manila

#### Scenario: AC-HOL-08 the due instant skips the non-business days
- **GIVEN** a start of Friday 2026-11-27 10:00 Manila and a target of 24 hours of business time
- **WHEN** the due instant is taken
- **THEN** it is Tuesday 2026-12-01 10:00 Manila, and the business time from the start to it is exactly 24 h

#### Scenario: AC-HOL-09 edge cases never raise
- **WHEN** the end is before the start, the instants are equal, the start is on a Sunday, and the dates are in 2028
- **THEN** the first two give 0, the Sunday start counts from Monday, and 2028 uses weekends only, with no error

