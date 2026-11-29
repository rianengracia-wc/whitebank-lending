## ADDED Requirements

### Requirement: Loan ops works Booking failed cases from a queue
The backoffice SHALL give loan ops and the supervisor a Booking failed queue showing, for each case, the applicant, amount, last failure time, attempts and last failure reason in plain words, and SHALL give loan ops (not the supervisor) a Retry booking action on the case that asks for confirmation, shows the result (booked, or failed again with the reason) and refreshes the queue. The status Booking failed SHALL be shown in words with a text label, not by colour alone (LND-BKG-005, LND-WF-006).

#### Scenario: AC-S3-33 the queue and the retry work at phone width
- **GIVEN** a Booking failed application and a 390 px wide window
- **WHEN** Marco opens the Booking failed queue, opens the case and retries
- **THEN** the queue rows read as cards without horizontal scrolling, the Retry booking button is reachable and at least 44 px high, and the confirmation names the application and the idempotency key reference

#### Scenario: AC-S3-33 the queue and the retry work at desktop width
- **GIVEN** the same case and a 1280 px wide window
- **WHEN** Marco retries and the core answers
- **THEN** the case shows Booked with the account number, or Booking failed with a new attempt and the reason, and nothing overlaps

#### Scenario: AC-S3-33 the supervisor sees the queue without the retry action
- **WHEN** Ella opens the Booking failed queue and a failed case
- **THEN** she sees the details and no Retry booking button, and the navigation of the other roles does not list the queue

#### Scenario: AC-S3-33 a refused retry shows a readable message
- **WHEN** a retry answers 409 or 503
- **THEN** the screen shows the problem detail in plain words and keeps the case on screen

### Requirement: Compliance works escalated cases from a queue and a read-only case
The backoffice SHALL give Compliance a queue of escalated cases and a read-only case view with the sanctions detail, labelled simulated and with no action buttons. Every other role SHALL see the same case as Declined with the read-only flag and the borrower-safe reason only, with no action buttons (LND-CMP-005, LND-WF-006).

#### Scenario: AC-S3-33 the read-only case works at both widths
- **GIVEN** Ramon's escalated case and windows of 390 px and 1280 px
- **WHEN** Diane opens the queue and the case
- **THEN** the detail is readable at both widths, a banner says the case is read-only and under Compliance review, and there is no action button

#### Scenario: AC-S3-33 a loan officer sees no sanctions wording
- **WHEN** a loan officer opens Ramon's case and its history
- **THEN** the screen shows Declined, the read-only banner and the generic reason, and no text on it mentions sanctions or screening

#### Scenario: AC-S3-33 the navigation fits the new roles
- **WHEN** Diane signs in, and when the demo operator signs in
- **THEN** Diane lands on the Compliance queue with only that entry, and the demo operator lands on a page that says the simulator switches are used through the API

### Requirement: The new screens follow the design contract and pass the layout check
Each new screen SHALL use the shared tokens and components, no hard-coded colours, currency or locale, readable focus states and labels, and SHALL pass the layout check at 390 px and 1280 px that S2 introduced (screens are shaped before they are built) (AC-S3-33, PLAN definition of done 9).

#### Scenario: AC-S3-33 the layout check passes for each new screen
- **WHEN** the layout check runs for the Booking failed queue, the failed case, the Compliance queue and the read-only case at 390 px and 1280 px
- **THEN** there is no horizontal page scroll, no text overlaps, and every control has an accessible name
