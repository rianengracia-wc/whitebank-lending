## MODIFIED Requirements

### Requirement: Each role lands on its home screen
The staff UI SHALL send a loan officer to the applications list after sign-in, an approver to the approver queue, and a loan ops user or supervisor to the booking queue.

#### Scenario: Landing by role
- **WHEN** Paolo Tan (loan officer), Rina Aquino (approver), Marco Bautista (loan ops) and Ella Reyes (loan ops supervisor) each sign in
- **THEN** Paolo sees the applications list, Rina sees the approver queue, and Marco and Ella see the booking queue

### Requirement: Navigation fits the role
The staff UI SHALL show navigation entries that suit the signed-in role (the loan officer's applications and referral queue, the approver's queue, the booking queue for loan ops), SHALL mark the active entry, and SHALL NOT rely on hiding entries for security, because the API enforces permissions.

#### Scenario: Entries by role
- **WHEN** a loan officer, an approver and a loan ops user each look at the navigation
- **THEN** each sees only the entries for their own work, and the entry of the current screen is marked as active

### Requirement: Case view explains the case in plain words
The case view SHALL show the status in words (Auto-approved, Referred, Recommended, Approved, Escalated, Declined, Offer accepted, Pending booking approval or Booked), the decision outcome with reason codes labelled "simulated", the offer, and the history, and SHALL use borrower-safe wording for a decline. For a referred case it SHALL show the primary referral trigger first.

#### Scenario: AC-F1-29 plain status and decision
- **GIVEN** an application that was auto-approved
- **WHEN** a permitted user opens its case view
- **THEN** it shows "Auto-approved", the decision outcome with reason codes and the label "simulated", the offer, and the history

#### Scenario: AC-F2-06 the referred case explains why it was referred
- **GIVEN** Joel's application is Referred
- **WHEN** a loan officer opens its case view
- **THEN** one line under the header names the primary trigger, and the view shows the applicant data, the rule results as pass or fail, the score 612 and grade C, the reason codes, the referral triggers and the bureau summary

### Requirement: Key screens work at phone and desktop widths
The sign-in, application form, case view, booking screens and every screen of the referral flow SHALL be usable at 375 px, 768 px, 1280 px, 1920 px and 2560 px without horizontal scrolling or hidden actions, SHALL fill the content column and be centred above its maximum width, and SHALL show a pointer cursor on everything clickable.

#### Scenario: AC-F1-32 phone width
- **GIVEN** a viewport 375 px wide
- **WHEN** a user opens the sign-in, application form, case view and booking screens
- **THEN** none scrolls horizontally and every action is reachable

#### Scenario: AC-F1-32 desktop width
- **GIVEN** a viewport 1280 px wide
- **WHEN** a user opens the same screens
- **THEN** none scrolls horizontally and every action is visible

#### Scenario: AC-F2-23 the referral screens at every width
- **WHEN** the referral queue, the case review, the approver queue, the approver case and the offer screen are opened at 375, 768, 1280, 1920 and 2560 px
- **THEN** none scrolls horizontally, none leaves a dead strip beside its content, and every clickable element shows a pointer cursor

## ADDED Requirements

### Requirement: The loan officer works referred cases from a queue
The staff UI SHALL give the loan officer a referral queue listing each referred case with applicant, amount over tenor, primary trigger, a status chip and the time since referral, and SHALL show the referral SLA target of one business day with the elapsed time on the case as information only (LND-WF-002, LND-WF-003, Partial: no breach alerts).

#### Scenario: AC-F2-04 the referral queue lists Joel's case
- **GIVEN** Joel's application is Referred
- **WHEN** a loan officer opens the referral queue
- **THEN** the row shows Joel Reyes, PHP 200,000.00 over 36 months, RF_THIN_FILE, the Referred chip and the time since referral

#### Scenario: AC-F2-22 the SLA is informational
- **GIVEN** a case referred more than one business day ago
- **WHEN** a loan officer opens it
- **THEN** the case shows the target of one business day and the elapsed time, and no alert, block or status change occurs

### Requirement: The loan officer records a recommendation on a form
The staff UI SHALL give the loan officer a recommendation form on a referred case (decision, amount and tenor for a counter-offer, reason code, rationale), SHALL show validation errors beside their fields, and SHALL ask for confirmation that repeats the applicant, the terms and the override reason before sending.

#### Scenario: AC-F2-09 an out-of-limit counter-offer shows its error beside the field
- **GIVEN** the recommendation form on Joel's case
- **WHEN** the officer enters an amount above the product limit and sends it
- **THEN** the API's message appears beside the amount, the entered values are kept and nothing is submitted

#### Scenario: AC-F2-10 the confirmation repeats the facts
- **WHEN** the officer completes the form for PHP 120,000.00 over 36 months with a reason code and a rationale and chooses to send
- **THEN** a confirmation repeats the applicant, the amount, the tenor and the reason code, and the recommendation is sent only after the officer confirms

### Requirement: The approver works recommended cases from a queue and a case screen
The staff UI SHALL give the approver a queue of recommended cases with the recommended terms, an Override chip with its reason code, the recommender and the limit headroom. The approver's case screen SHALL show, above the buttons, the recommender, the decision, the reason code and rationale, her own authority limit, and the request beside the counter-offer with the changed values marked. Approve SHALL be the primary action and Decline a secondary one. An approval above her limit SHALL show the block and the Escalated state with its history entry, and the confirmation SHALL repeat the applicant, the amount and the tenor (LND-WF-004, LND-AIS-011).

#### Scenario: AC-F2-24 the queue row carries the decisive facts
- **GIVEN** Paolo recommended a counter-offer on Joel's case
- **WHEN** the approver opens her queue
- **THEN** the row shows PHP 120,000.00 over 36 months, the Override chip with OV_MITIGATING_FACTORS, Paolo, and the headroom against PHP 1,000,000.00

#### Scenario: AC-F2-12 the approver's case compares the request and the counter-offer
- **WHEN** Rina opens Joel's recommended case
- **THEN** the request (PHP 200,000.00 over 36 months) and the counter-offer (PHP 120,000.00 over 36 months) appear side by side with the changed values marked, above the Approve and Decline buttons, next to "Your limit PHP 1,000,000.00"

#### Scenario: AC-F2-13 an out-of-limit approval shows the block and the escalation
- **GIVEN** a Recommended case above Rina's limit
- **WHEN** she confirms the approval
- **THEN** the screen shows the API's message naming the limit, the case status Escalated and the history entry, and the Approve button is gone

### Requirement: The offer screen shows the counter-offer and its acceptance
The staff UI SHALL show an approved counter-offer as the offer with the original request beside it, SHALL keep Mark accepted unavailable with the reason shown until the case is approved, and SHALL ask for confirmation before marking it accepted (LND-WF-009).

#### Scenario: AC-F2-18 acceptance is unavailable before approval
- **GIVEN** Joel's case is Recommended
- **WHEN** a loan officer opens it
- **THEN** Mark accepted is not offered and the screen says the offer must be approved first

### Requirement: Every screen follows the design contract and passes the layout check
Every screen of this change SHALL be shaped before it is built, SHALL follow `DESIGN.md`, SHALL use the shared formatters and the tenant theme tokens, and SHALL pass `docs/ui-checks/layout-check.md` with no failures before the change is shipped.

#### Scenario: AC-F2-23 the layout check passes for every new screen
- **WHEN** the layout check runs against the referral queue, case review, approver queue, approver case and offer screens
- **THEN** it reports no failures at any of its five widths
