## MODIFIED Requirements

### Requirement: Staff sign in with demo credentials
The staff UI SHALL show a sign-in screen with a role dropdown of the seeded demo users instead of a list of every user and without a User name field, SHALL send unsigned users to it, and SHALL let a signed-in user sign out. The role picked SHALL be the account that signs in, SHALL NOT fill the password, and signing in with no role picked SHALL send no request and say to choose a role; the screen SHALL state the demo password once. A signed-in user who opens the sign-in screen SHALL be sent to the home screen of their role.

#### Scenario: AC-F1-01 sign in as a role
- **GIVEN** the sign-in screen
- **WHEN** a user enters the credentials of a seeded demo user
- **THEN** the user is signed in and lands on the home screen of their role

#### Scenario: AC-LGN-02 the role list
- **GIVEN** the sign-in screen
- **WHEN** a user opens the role dropdown
- **THEN** it offers the ten roles of the seeded users, with the low-limit approver as its own option, and the page lists no user names outside the dropdown

#### Scenario: AC-LGN-03 the picked role is the account
- **GIVEN** the sign-in screen
- **WHEN** a user picks "Loan officer" and types the demo password
- **THEN** the sign-in request carries the user name `paolo`, the Password was empty until typed, and the screen has no User name field

#### Scenario: AC-LGN-04 no role picked
- **GIVEN** the sign-in screen with "Choose a role" still selected
- **WHEN** a user presses Sign in
- **THEN** no request is sent and the screen says "Choose a role to sign in."

#### Scenario: AC-LGN-08 signed-in user is sent away from sign-in
- **GIVEN** a signed-in user
- **WHEN** the user opens the sign-in screen
- **THEN** the user is sent to the home screen of their role

#### Scenario: Unsigned user is sent to sign-in
- **WHEN** a user who is not signed in opens any screen other than sign-in
- **THEN** the user is shown the sign-in screen

#### Scenario: Sign out
- **GIVEN** a signed-in user
- **WHEN** the user signs out
- **THEN** the user is shown the sign-in screen and cannot reach other screens without signing in again

### Requirement: Bad credentials give a readable message
The sign-in screen SHALL show a readable message for a failed sign-in and SHALL NOT say whether the user name or the password was wrong. A sign-in refused for too many attempts (429) SHALL say to wait and try again, and any other failure SHALL say that sign-in is not available.

#### Scenario: AC-F1-01 wrong password
- **WHEN** a user enters a valid user name with a wrong password
- **THEN** the screen shows a message that the sign-in details are not correct, without naming the field

#### Scenario: AC-LGN-06 too many attempts
- **WHEN** the sign-in request is answered 429
- **THEN** the screen shows a message that says to wait a minute and try again, without naming a field
