# backoffice-shell Specification

## Purpose
Gives bank staff a single application shell to sign in to and work from later, usable on a phone and on a desktop, so every later screen has a place to live.
## Requirements
### Requirement: Shell is usable at phone and desktop widths
The shell SHALL be usable by a signed-in user at a phone width of 375 px and a desktop width of 1280 px, with no horizontal scrolling and the navigation reachable at both widths. A user who is not signed in sees the sign-in screen instead.

#### Scenario: Phone width
- **GIVEN** a signed-in user and a viewport 375 px wide
- **WHEN** the user opens any screen
- **THEN** the page does not scroll horizontally and the navigation can be opened from a visible control

#### Scenario: Desktop width
- **GIVEN** a signed-in user and a viewport 1280 px wide
- **WHEN** the user opens any screen
- **THEN** the page does not scroll horizontally and the navigation is visible alongside the content

### Requirement: Unknown addresses show a readable not-found page
The backoffice SHALL answer an unknown address from a signed-in user with a readable not-found page inside the shell, and SHALL NOT expose a stack trace or internal error text. A user who is not signed in is sent to the sign-in screen first.

#### Scenario: Unknown address
- **GIVEN** a signed-in user
- **WHEN** the user opens an address that does not exist
- **THEN** the page states that it was not found, offers a way back to the home screen, and shows no stack trace

### Requirement: The console shows which environment it is
The staff console SHALL show a small label with the environment name (`develop` or `staging`) on every page of the signed-in shell. The label SHALL sit in the layout flow (under the product name in the sidebar and in the header on a phone), SHALL NOT be fixed over the page, and SHALL NOT cover the sidebar's user panel, Sign out or page content at phone and desktop widths. The sign-in page SHALL NOT show the label.

#### Scenario: Label on a signed-in page
- **GIVEN** the console runs with `APP_ENV` `develop` and a staff user is signed in
- **WHEN** the user opens any page
- **THEN** the label "develop" is visible without changing what the page does

#### Scenario: No label on the sign-in page
- **GIVEN** the console runs with `APP_ENV` `staging` (or `develop`) and nobody is signed in
- **WHEN** a visitor opens the sign-in page
- **THEN** no environment label is shown and no text "Environment:" is in the page

#### Scenario: The error page is unchanged
- **GIVEN** `NODE_ENV` is `production` and a required setting is missing
- **WHEN** any page is rendered
- **THEN** the console shows the same error page as before, with no label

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

