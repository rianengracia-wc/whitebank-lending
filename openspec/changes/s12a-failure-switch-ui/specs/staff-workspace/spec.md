## ADDED Requirements

### Requirement: The Demo page lets the demo operator switch on a failure
The Demo page (`/demo`) SHALL show the demo operator a "Simulate a failure" section with the Simulated label, the state of every simulator switch in words (`Working`, `Outage, N calls left`, `Outage until cleared`) read from the API, with the core and the bureau each shown beside its own button, the other four in a list, and one summary line announced politely to assistive technology (`No failure is armed.` or `Armed: ...`), and three buttons: "Make the next booking fail", "Make the next bureau check fail" and "Clear all failures". The first two set that one switch to outage for 3 calls; the third sets every switch that is not off to off, and is disabled when none is. When the API says demo mode is off, the section SHALL show a notice and no button. A refused change SHALL show the API's `detail` and the state SHALL be read again from the API. While a change is in flight the buttons SHALL be disabled. Every other role SHALL see only the not-allowed message and make no call to the switches (ADR-002 R3, A40, ADR-003).

#### Scenario: AC-S12A-01 the state is shown in words
- **GIVEN** demo mode on, the core in outage with 2 calls left and every other switch off
- **WHEN** the demo operator opens the Demo page
- **THEN** the section carries the Simulated label, the Core group shows Outage, 2 calls left beside its button, the Bureau group and the four other switches show Working, and the summary says Armed: Core (Outage, 2 calls left).

#### Scenario: AC-S12A-02 the booking button sets the core outage for 3 calls
- **WHEN** the demo operator presses "Make the next booking fail"
- **THEN** one request sets the core to outage with 3 calls, no other switch is touched, the Core group then shows Outage, 3 calls left and the summary says Armed: Core (Outage, 3 calls left)

#### Scenario: AC-S12A-03 the bureau button sets the bureau outage for 3 calls
- **WHEN** the demo operator presses "Make the next bureau check fail"
- **THEN** one request sets the bureau to outage with 3 calls, no other switch is touched, and the section then says Bureau: Outage, 3 calls left

#### Scenario: AC-S12A-04 clear sets only the switches that are on to off
- **GIVEN** the core and the OCR switch not off
- **WHEN** the demo operator presses "Clear all failures"
- **THEN** exactly those two are set to off and the section says Working for all six

#### Scenario: AC-S12A-04 clear is disabled when nothing is on
- **GIVEN** every switch off
- **THEN** "Clear all failures" is disabled and pressing it sends nothing

#### Scenario: AC-S12A-05 demo mode off shows a notice
- **GIVEN** the API answers the switch read with 403
- **WHEN** the demo operator opens the Demo page
- **THEN** the section says demo mode is off and the switches cannot be changed, and shows no button and sends no change

#### Scenario: AC-S12A-06 a refused change shows the API's words
- **GIVEN** the API refuses a change with a 403 and a `detail`
- **WHEN** the demo operator presses a button
- **THEN** an alert in the section shows that `detail` and the state is read again

#### Scenario: AC-S12A-07 another role makes no switch call
- **WHEN** a role other than the demo operator opens the Demo page
- **THEN** it sees "Only the demo operator can use this page." and no request goes to the switches

#### Scenario: AC-S12A-09 one press sends one request
- **WHEN** the demo operator presses a button twice quickly
- **THEN** the buttons are disabled while the first change is in flight and one request is sent

#### Scenario: AC-S12A-10 the Demo page passes the layout check
- **WHEN** the layout check runs on `/demo` at 375, 768, 1280, 1920 and 2560 px as the demo operator
- **THEN** it reports no failure

## MODIFIED Requirements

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
- **THEN** Diane lands on the Compliance queue with only that entry, and the demo operator lands on the Demo page, which offers the failure buttons and the booked-loan marks (AC-S12A-13)
