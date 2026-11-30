## MODIFIED Requirements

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
