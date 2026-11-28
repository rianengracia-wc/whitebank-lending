# staff-workspace Specification

## Purpose
Gives bank staff the screens to sign in, create and review loan applications, and prepare and approve bookings, with each role seeing the work that suits it.

## Requirements

### Requirement: Staff sign in with demo credentials
The staff UI SHALL show a sign-in screen that lists the demo credentials, SHALL send unsigned users to it, and SHALL let a signed-in user sign out.

#### Scenario: AC-F1-01 sign in as a role
- **GIVEN** the sign-in screen
- **WHEN** a user enters the credentials of a seeded demo user
- **THEN** the user is signed in and lands on the home screen of their role

#### Scenario: Unsigned user is sent to sign-in
- **WHEN** a user who is not signed in opens any screen other than sign-in
- **THEN** the user is shown the sign-in screen

#### Scenario: Sign out
- **GIVEN** a signed-in user
- **WHEN** the user signs out
- **THEN** the user is shown the sign-in screen and cannot reach other screens without signing in again

### Requirement: Bad credentials give a readable message
The sign-in screen SHALL show a readable message for a failed sign-in and SHALL NOT say whether the user name or the password was wrong.

#### Scenario: AC-F1-01 wrong password
- **WHEN** a user enters a valid user name with a wrong password
- **THEN** the screen shows a message that the sign-in details are not correct, without naming the field

### Requirement: Each role lands on its home screen
The staff UI SHALL send a loan officer or approver to the applications list after sign-in, and a loan ops user or supervisor to the booking queue.

#### Scenario: Landing by role
- **WHEN** Paolo Tan (loan officer), Rina Aquino (approver), Marco Bautista (loan ops) and Ella Reyes (loan ops supervisor) each sign in
- **THEN** the first two see the applications list and the last two see the booking queue

### Requirement: Navigation fits the role
The staff UI SHALL show navigation entries that suit the signed-in role, SHALL mark the active entry, and SHALL NOT rely on hiding entries for security, because the API enforces permissions.

#### Scenario: Entries by role
- **WHEN** a loan officer and a loan ops user each look at the navigation
- **THEN** each sees only the entries for their own work, and the entry of the current screen is marked as active

### Requirement: Pages are accessible to keyboard and screen readers
Every page SHALL make a skip-to-content link its first focusable element and SHALL have exactly one h1, and the phone-width navigation sheet SHALL close when an entry is chosen.

#### Scenario: Skip link
- **WHEN** a user presses Tab once on any page
- **THEN** focus lands on the skip-to-content link, and using it moves focus to the main content

#### Scenario: One heading
- **WHEN** any page is displayed
- **THEN** it contains exactly one h1

#### Scenario: Phone navigation closes
- **GIVEN** a phone-width viewport with the navigation sheet open
- **WHEN** the user chooses an entry
- **THEN** the sheet closes and the chosen screen is shown

### Requirement: Loan officer captures an application
The staff UI SHALL give a loan officer a form with applicant, product, amount, tenor and three consent checkboxes (credit check, data processing, terms), SHALL show field-level errors from the API beside the fields, and SHALL ask for confirmation before submitting.

#### Scenario: AC-F1-29 confirm before submit
- **GIVEN** a loan officer who completed the form
- **WHEN** the officer chooses to submit
- **THEN** a confirmation is shown first and the application is sent only after the officer confirms

#### Scenario: AC-F1-30 field errors beside fields
- **GIVEN** a form with an amount above the product limit
- **WHEN** the API answers with field-level errors
- **THEN** each message appears beside its field and the entered values are kept

### Requirement: Case view explains the case in plain words
The case view SHALL show the status in words (Auto-approved, Referred, Declined, Offer accepted, Pending booking approval or Booked), the decision outcome with reason codes labelled "simulated", the offer, and the history, and SHALL use borrower-safe wording for a decline.

#### Scenario: AC-F1-29 plain status and decision
- **GIVEN** an application that was auto-approved
- **WHEN** a permitted user opens its case view
- **THEN** it shows "Auto-approved", the decision outcome with reason codes and the label "simulated", the offer, and the history

### Requirement: Consequential actions ask for confirmation
The staff UI SHALL ask for confirmation before it submits an application, accepts an offer, prepares a booking or approves a booking, and SHALL NOT run the action if the user cancels.

#### Scenario: AC-F1-29 cancel changes nothing
- **GIVEN** a user who chose to accept an offer
- **WHEN** the user cancels at the confirmation
- **THEN** no request is sent and the status is unchanged

#### Scenario: AC-F1-29 confirmation runs the action
- **GIVEN** a supervisor who chose to approve a booking
- **WHEN** the supervisor confirms
- **THEN** the booking is approved

### Requirement: Booking screens support maker and checker
The staff UI SHALL let loan ops or the supervisor prepare a booking and let a different supervisor approve it, and after approval SHALL show the loan account number, the schedule table and the disbursement, all labelled "simulated".

#### Scenario: Prepare then approve
- **GIVEN** an application at Offer accepted
- **WHEN** Marco Bautista prepares the booking and Ella Reyes approves it
- **THEN** the case shows Booked with the loan account number, the schedule table and the disbursement

### Requirement: API errors are shown as readable messages
The staff UI SHALL show the `detail` of an API error as a readable message and SHALL NOT show raw JSON or a stack trace.

#### Scenario: AC-F1-30 maker-checker refusal
- **GIVEN** a supervisor who prepared a booking
- **WHEN** the same supervisor tries to approve it and the API refuses
- **THEN** the screen shows the refusal as a readable message and the status stays Pending booking approval

### Requirement: Key screens work at phone and desktop widths
The sign-in, application form, case view and booking screens SHALL be usable at 375 px and 1280 px without horizontal scrolling or hidden actions.

#### Scenario: AC-F1-32 phone width
- **GIVEN** a viewport 375 px wide
- **WHEN** a user opens the sign-in, application form, case view and booking screens
- **THEN** none scrolls horizontally and every action is reachable

#### Scenario: AC-F1-32 desktop width
- **GIVEN** a viewport 1280 px wide
- **WHEN** a user opens the same screens
- **THEN** none scrolls horizontally and every action is visible
