## Purpose
Keeps a bank's name, logo, theme colours, locale, currency, date format and time zone in versioned configuration, so the console and its formatters change per tenant without any code change, and a bad setting never breaks the screen.

## ADDED Requirements

### Requirement: Tenant settings are versioned configuration
The system SHALL hold the tenant's product name, an optional logo, the theme colours a tenant may override, a locale, a currency, a date format and a time zone as a versioned settings record, seeded for WhiteBank (locale en-PH, currency PHP, time zone Asia/Manila). The latest active version SHALL be the one served (LND-PLT-003, LND-NFR-007; Partial: seeded rows, no editor).

#### Scenario: AC-PLT-01 the seeded settings are served
- **GIVEN** the database is seeded
- **WHEN** the active tenant settings are read
- **THEN** they hold the product name "WhiteBank Lending", locale en-PH, currency PHP and time zone Asia/Manila, with a version number

#### Scenario: AC-PLT-01 the latest active version wins
- **GIVEN** two versions of the settings, the newer one active
- **WHEN** the settings are read
- **THEN** the newer version is returned

### Requirement: Tenant settings are readable by every signed-in role and hold no secrets
`GET /tenant-config` SHALL require a sign-in like every other route except `GET /health` and sign-in (ADR-003 R1), SHALL answer every role, and SHALL return branding and formatting settings only: no secret, credential, user data or provider setting. The sign-in screen, which has no token, SHALL use the built-in default theme. Opening the route for sign-in theming needs an amendment of ADR-003 R1 approved by the product owner and is not part of this change (LND-PLT-003).

#### Scenario: AC-PLT-02 every signed-in role gets branding only
- **WHEN** each of the four roles calls `GET /tenant-config` with a token
- **THEN** each answer is 200 with the name, logo, theme colours, locale, currency, date format, time zone and version, and no other field

#### Scenario: AC-PLT-02 the route is not open
- **WHEN** an unauthenticated client calls `GET /tenant-config` or any route except sign-in and `GET /health`
- **THEN** the answer is 401

### Requirement: An invalid setting falls back to the default theme
When a settings record is read, the system SHALL validate it: colours are valid colours, the currency and locale are known, and every text and background pair of the theme meets a 4.5:1 contrast ratio. An invalid record SHALL NOT be served; the built-in default theme SHALL be served instead and the reason SHALL be logged without the values (LND-PLT-003, WCAG 2.2 AA).

#### Scenario: AC-PLT-03 a low-contrast theme is rejected
- **GIVEN** a settings record whose accent text on the page background is below 4.5:1
- **WHEN** the settings are read
- **THEN** the default theme is served and the log names the failed check without the colour values

#### Scenario: AC-PLT-03 an unknown currency or locale is rejected
- **GIVEN** settings with currency "XXX1" or locale "zz-ZZ"
- **WHEN** the settings are read
- **THEN** the default theme is served

### Requirement: The console applies the tenant theme before first paint
The staff console SHALL read the tenant settings on the server and SHALL set the theme colours as CSS variables before the first paint, so there is no flash of the default theme. Components SHALL read tokens and SHALL NOT use fixed colours (LND-PLT-003).

#### Scenario: AC-PLT-04 the theme is in the first response
- **WHEN** a signed-in user requests a case page and the applications list
- **THEN** the HTML of each already carries the tenant's colour variables, product name and page title

#### Scenario: AC-PLT-04 the sign-in page uses the default theme
- **WHEN** the sign-in page is requested
- **THEN** it carries the built-in default WhiteBank theme, because no token exists yet

### Requirement: A different tenant looks different without code changes
Changing the settings values SHALL change the shell, the page titles and the case screens of a signed-in user without a code change (LND-NFR-007).

#### Scenario: AC-PLT-05 two tenants render differently
- **GIVEN** a second settings record with another product name and accent colour
- **WHEN** the same screens are rendered with each record
- **THEN** the name, the accent and the title differ, and the layout is identical

### Requirement: The console falls back safely when settings are unavailable
When the tenant settings cannot be fetched or fail validation, the console SHALL use the built-in default theme and keep working. It SHALL NOT show a blank or broken page (LND-PLT-003).

#### Scenario: AC-PLT-06 the API is unreachable
- **GIVEN** `GET /tenant-config` fails or returns an invalid record
- **WHEN** a user opens the sign-in screen or a signed-in screen
- **THEN** the default WhiteBank theme is shown and the screen works

### Requirement: Money is formatted from the tenant currency and locale and stays exact
Amounts SHALL be formatted from the tenant currency and locale (the currency code before the amount, the grouping and decimal symbols of the locale) and SHALL stay exact decimal strings: no number SHALL be parsed as a float to format it. With PHP and en-PH the output SHALL be identical to today's (ADR-001, LND-PLT-003).

#### Scenario: AC-PLT-07 PHP with en-PH reproduces today's output
- **WHEN** "150000.00", "0.05" and "169464.49" are formatted for PHP and en-PH
- **THEN** the results are "PHP 150,000.00", "PHP 0.05" and "PHP 169,464.49"

#### Scenario: AC-PLT-07 another locale changes the separators, not the digits
- **WHEN** "1234567.89" is formatted for EUR and de-DE
- **THEN** the result is "EUR 1.234.567,89", and a value with 17 significant digits such as "123456789012345.67" keeps every digit

### Requirement: Dates and times follow the tenant locale, format and time zone
Dates and times SHALL be formatted from the tenant locale, date format and time zone. The business dates the API computes (an applicant's age, the day a decision is made) SHALL use the tenant time zone (LND-PLT-003).

#### Scenario: AC-PLT-08 a timestamp is shown in the tenant time zone
- **WHEN** 2026-11-27T20:00:00Z is formatted for time zone Asia/Manila and locale en-PH
- **THEN** it shows "Nov 28, 2026, 4:00 AM"

### Requirement: Components use the shared formatters
Every place the UI shows an amount, a rate or a date SHALL use the shared formatters. A test SHALL fail when a component formats money or a date itself or contains a hard-coded currency or locale (LND-NFR-007).

#### Scenario: AC-PLT-09 a component that formats on its own fails the guard
- **GIVEN** a component file that contains a hard-coded "PHP" string or a direct `toLocaleString` call
- **WHEN** the guard test runs
- **THEN** it fails and names the file
