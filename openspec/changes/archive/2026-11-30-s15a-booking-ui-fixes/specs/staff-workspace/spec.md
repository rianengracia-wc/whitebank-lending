## ADDED Requirements

### Requirement: Every list row shows the terms in force
Every console row that shows an application's amount and tenor SHALL show its terms in force: the offered amount and tenor once the application has an offer, else the requested amount and tenor. The rows and the confirmation dialogs SHALL take them from one function so they cannot differ. Money SHALL be shown only through the shared formatter on the decimal string. A row for a case that has no offer yet (a referral or Compliance queue row) keeps showing the request, and the approver queue keeps showing the recommended counter-offer with the request beside it (LND-WF-009).

#### Scenario: AC-S15A-02 the applications list shows the offered terms
- **GIVEN** Joel requested PHP 200,000.00 over 36 months and the approved counter-offer is PHP 120,000.00 over 36 months, and the case is Offer accepted
- **WHEN** a loan officer opens the applications list
- **THEN** Joel's row shows PHP 120,000.00 and 36 months, and does not show PHP 200,000.00

#### Scenario: AC-S15A-03 the booking queue shows the offered terms in every group
- **GIVEN** Joel's case, with the same counter-offer, is in Ready to prepare, another such case is in Waiting for approval and another is Booked
- **WHEN** Marco and then Ella open the booking queue
- **THEN** every one of the three rows shows PHP 120,000.00 and 36 months

#### Scenario: AC-S15A-04 the row and the confirmation say the same
- **GIVEN** Joel's counter-offer case
- **WHEN** the person opens the Accept offer, Prepare booking or Approve booking confirmation from the list or the queue
- **THEN** the amount and tenor in the confirmation are the text the row shows

#### Scenario: AC-S15A-06 a case without an offer shows the request
- **GIVEN** a Referred application requested at PHP 200,000.00 over 36 months
- **WHEN** it is listed in the applications list and the referral queue
- **THEN** both show PHP 200,000.00 and 36 months

## MODIFIED Requirements

### Requirement: Booking screens support maker and checker
The staff UI SHALL let loan ops prepare a booking and let a different supervisor approve it, and after approval SHALL show the loan account number, the schedule table and the disbursement, all labelled "simulated". The supervisor SHALL see no Prepare booking action on the case page or in the booking queue, because the API does not let the supervisor prepare (A-S15A-1).

#### Scenario: Prepare then approve
- **GIVEN** an application at Offer accepted
- **WHEN** Marco Bautista prepares the booking and Ella Reyes approves it
- **THEN** the case shows Booked with the loan account number, the schedule table and the disbursement

#### Scenario: AC-S15A-13 the supervisor has no Prepare booking button
- **GIVEN** one case Ready to prepare and one Waiting for approval
- **WHEN** Ella opens the booking queue and then the Ready case
- **THEN** the Ready row and the case page have no Prepare booking button, and the Waiting row has Approve booking

### Requirement: API errors are shown as readable messages
The staff UI SHALL show the `detail` of an API error as a readable message and SHALL NOT show raw JSON or a stack trace.

#### Scenario: AC-F1-30 maker-checker refusal
- **GIVEN** a prepared booking whose stored preparer is the supervisor (the supervisor cannot prepare through the API, A-S15A-1)
- **WHEN** the same supervisor tries to approve it and the API refuses
- **THEN** the screen shows the refusal as a readable message and the status stays Pending booking approval
