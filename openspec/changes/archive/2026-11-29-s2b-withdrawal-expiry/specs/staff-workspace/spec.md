## MODIFIED Requirements

### Requirement: Case view explains the case in plain words
The case view SHALL show the status in words (Auto-approved, Referred, Recommended, Approved, Escalated, Declined, Offer accepted, Pending booking approval, Booked, Withdrawn, Cancelled or Expired), the decision outcome with reason codes labelled "simulated", the offer with its expiry time while the offer is open, and the history, and SHALL use borrower-safe wording for a decline. For a referred case it SHALL show the primary referral trigger first. For a Withdrawn or Cancelled case it SHALL show the closure reason, who closed it and when; for an Expired case it SHALL say the offer expired and when.

#### Scenario: AC-F1-29 plain status and decision
- **GIVEN** an application that was auto-approved
- **WHEN** a permitted user opens its case view
- **THEN** it shows "Auto-approved", the decision outcome with reason codes and the label "simulated", the offer, and the history

#### Scenario: AC-F2-06 the referred case explains why it was referred
- **GIVEN** Joel's application is Referred
- **WHEN** a loan officer opens its case view
- **THEN** one line under the header names the primary trigger, and the view shows the applicant data, the rule results as pass or fail, the score 612 and grade C, the reason codes, the referral triggers and the bureau summary

#### Scenario: AC-S2B-21 the offer shows its expiry
- **GIVEN** an Auto-approved case with an open offer
- **WHEN** a loan officer opens its case view
- **THEN** the offer shows the expiry date and time in the tenant's format

#### Scenario: AC-S2B-21 a closed case shows why
- **GIVEN** a Withdrawn case, a Cancelled case and an Expired case
- **WHEN** a loan officer opens each
- **THEN** each shows its own status label, the first two show the reason, who and when, the third says the offer expired and when, and the history panel lists the closure or expiry entry

### Requirement: Consequential actions ask for confirmation
The staff UI SHALL ask for confirmation before it submits an application, accepts an offer, prepares a booking, approves a booking, withdraws a case or cancels a case, and SHALL NOT run the action if the user cancels. The withdraw and cancel confirmations SHALL ask for the reason and SHALL NOT send the request while it is blank.

#### Scenario: AC-F1-29 cancel changes nothing
- **GIVEN** a user who chose to accept an offer
- **WHEN** the user cancels at the confirmation
- **THEN** no request is sent and the status is unchanged

#### Scenario: AC-F1-29 confirmation runs the action
- **GIVEN** a supervisor who chose to approve a booking
- **WHEN** the supervisor confirms
- **THEN** the booking is approved

#### Scenario: AC-S2B-20 withdrawing asks for a reason
- **GIVEN** a loan officer who chose to withdraw a case
- **WHEN** the reason is blank and the user confirms, and then the reason is filled and the user confirms
- **THEN** the first sends no request and shows the field error, the second sends the request with the reason

## ADDED Requirements

### Requirement: The loan officer closes a case from the case view
The case view SHALL show Withdraw and Cancel to a loan officer on a case in a withdrawable status, and SHALL NOT show them to any other role or on any other status. The screen SHALL show the API's readable message when the API refuses, and SHALL work at phone and desktop widths without horizontal scrolling or hidden actions (LND-WF-012).

#### Scenario: AC-S2B-20 the actions follow role and status
- **GIVEN** a Referred case
- **WHEN** a loan officer opens it, and then an approver opens a Recommended case
- **THEN** the loan officer sees Withdraw and Cancel, the approver sees neither, and neither role sees them on a Booked or Withdrawn case

#### Scenario: AC-S2B-20 a refusal is readable
- **GIVEN** a loan officer whose case was closed by someone else a moment ago
- **WHEN** the loan officer confirms a withdrawal
- **THEN** the screen shows the API's message and the status shown is refreshed

#### Scenario: AC-S2B-22 the closure actions fit phone and desktop widths
- **GIVEN** a case view at 375 px and at 1280 px
- **WHEN** a loan officer opens the confirmation
- **THEN** the dialog, the reason field and both buttons are visible without horizontal scrolling
