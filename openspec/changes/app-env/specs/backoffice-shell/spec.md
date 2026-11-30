## ADDED Requirements

### Requirement: The console shows which environment it is
The staff console SHALL show a small label with the environment name (`develop` or `staging`) on every page, signed in or not. The label SHALL sit in the layout flow (under the product name in the sidebar and in the header on a phone, above the form on the sign-in page), SHALL NOT be fixed over the page, and SHALL NOT cover the sidebar's user panel, Sign out or page content at phone and desktop widths.

#### Scenario: Label on a signed-in page
- **GIVEN** the console runs with `APP_ENV` `develop` and a staff user is signed in
- **WHEN** the user opens any page
- **THEN** the label "develop" is visible without changing what the page does

#### Scenario: Label on the sign-in page
- **GIVEN** the console runs with `APP_ENV` `staging` and nobody is signed in
- **WHEN** a visitor opens the sign-in page
- **THEN** the label "staging" is visible

### Requirement: The console refuses to run in production without its environment and API address
In production mode the console SHALL require `APP_ENV` and `API_BASE_URL`, SHALL NOT fall back to a local address for the API, and SHALL stop with a message that names the missing setting and no value. Outside production mode `API_BASE_URL` SHALL default to the local API and `APP_ENV` to `develop`. Both settings SHALL be read on the server only and never sent to the browser as settings.

#### Scenario: Production without the API address
- **GIVEN** `NODE_ENV` is `production` and `API_BASE_URL` is not set
- **WHEN** any page is rendered, signed in or not
- **THEN** the console shows an error naming `API_BASE_URL`, not the sign-in page, the default tenant or "The service is not reachable", and no request goes to a local address

#### Scenario: Production without the environment name
- **GIVEN** `NODE_ENV` is `production` and `APP_ENV` is not set
- **WHEN** a page is rendered
- **THEN** the console shows an error naming `APP_ENV`

#### Scenario: Production with an unknown environment name
- **GIVEN** `NODE_ENV` is `production` and `APP_ENV` is `prod`
- **WHEN** a page is rendered
- **THEN** the console shows an error that names `APP_ENV` as missing or invalid and does not echo the value

#### Scenario: Local development needs no settings
- **GIVEN** `NODE_ENV` is not `production` and neither setting is set
- **WHEN** a developer opens the console
- **THEN** it talks to the API on the local address and the label reads "develop"
