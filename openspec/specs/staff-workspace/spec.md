# staff-workspace Specification

## Purpose
Gives bank staff the screens to sign in, create and review loan applications, and prepare and approve bookings, with each role seeing the work that suits it.
## Requirements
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
The case view SHALL show the status in words (Auto-approved, Referred, Recommended, Approved, Escalated, Declined, Offer accepted, Pending booking approval, Booked, Withdrawn, Cancelled or Expired), the decision outcome with reason codes labelled "simulated", the offer with its expiry time while the offer is open, and the history, and SHALL use borrower-safe wording for a decline. For a referred case it SHALL show the primary referral trigger first. For a Withdrawn or Cancelled case it SHALL show the closure reason, who closed it and when; for an Expired case it SHALL say the offer expired and when. A trigger raised after the decision (RF_INCOME_MISMATCH) SHALL be listed with its staff text in the decision area, after the decision's own reason codes, labelled as raised from a document check.

#### Scenario: AC-F1-29 plain status and decision
- **GIVEN** an application that was auto-approved
- **WHEN** a permitted user opens its case view
- **THEN** it shows "Auto-approved", the decision outcome with reason codes and the label "simulated", the offer, and the history

#### Scenario: AC-F2-06 the referred case explains why it was referred
- **GIVEN** Joel's application is Referred
- **WHEN** a loan officer opens its case view
- **THEN** one line under the header names the primary trigger, and the view shows the applicant data, the rule results as pass or fail, the score 612 and grade C, the reason codes, the referral triggers and the bureau summary

#### Scenario: AC-S5B-17 the case view shows the raised trigger
- **GIVEN** Maria's Auto-approved case was referred by an income mismatch
- **WHEN** a loan officer opens its case view
- **THEN** the line under the header names the income mismatch as the primary trigger and the decision area lists RF_INCOME_MISMATCH with its staff text, labelled as raised from a document check, with the decision's own reason codes unchanged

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

### Requirement: The loan officer works referred cases from a queue
The staff UI SHALL give the loan officer a referral queue listing each referred case with applicant, amount over tenor, primary trigger, a status chip and the time since referral, and SHALL show the referral SLA target of one business day with the elapsed time on the case as information only (LND-WF-002, LND-WF-003, Partial: no breach alerts). The elapsed time on the queue and on the case SHALL be business time from the tenant holiday calendar, by the same function. The case timer SHALL also show the due date and time and name the days it did not count (weekends and holidays, for example "Not counted: Sat 28 Nov, Sun 29 Nov, Mon 30 Nov (Bonifacio Day)") with the "Simulated calendar" label, and past the due time it SHALL say so in words, with no alert, block or status change. When the calendar cannot be loaded the queue and the case SHALL show the clock time as before, with no alert (LND-PLT-005). The queue SHALL name RF_INCOME_MISMATCH in words ("Income does not match the payslip") when it is a case's trigger.

#### Scenario: AC-F2-04 the referral queue lists Joel's case
- **GIVEN** Joel's application is Referred
- **WHEN** a loan officer opens the referral queue
- **THEN** the row shows Joel Reyes, PHP 200,000.00 over 36 months, RF_THIN_FILE, the Referred chip and the time since referral

#### Scenario: AC-F2-22 the SLA is informational
- **GIVEN** a case referred more than one business day ago
- **WHEN** a loan officer opens it
- **THEN** the case shows the target of one business day and the elapsed time, and no alert, block or status change occurs

#### Scenario: AC-S5B-17 the queue names the income mismatch in words
- **GIVEN** Maria's case was referred by an income mismatch
- **WHEN** a loan officer opens the referral queue
- **THEN** the row shows the trigger in words, not as a bare code

#### Scenario: AC-HOL-10 the case timer counts business time and names what it skipped
- **GIVEN** a case referred Friday 2026-11-27 17:00 Manila, read on Tuesday 2026-12-01 at 09:00
- **WHEN** a loan officer opens it
- **THEN** the timer shows the target of one business day, the elapsed business time of 16 h, the due date and time, "Not counted: Sat 28 Nov, Sun 29 Nov, Mon 30 Nov (Bonifacio Day)" and "Simulated calendar", not "4 days ago"

#### Scenario: AC-HOL-11 past the due time the timer says so and nothing else happens
- **GIVEN** a case whose business time is over 24 hours
- **WHEN** a loan officer opens it
- **THEN** the timer says the due time has passed, and no alert appears, no action is blocked and the status is unchanged

#### Scenario: AC-HOL-12 the queue and the case agree
- **GIVEN** the same referral on the queue and on the case
- **WHEN** a loan officer reads both
- **THEN** both show the same business elapsed time and the target of one business day

#### Scenario: AC-HOL-13 the timer degrades without the calendar
- **GIVEN** the calendar request fails
- **WHEN** a loan officer opens the queue and a referred case
- **THEN** both show the clock elapsed time as before, with no alert and no blocked action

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
- **THEN** Diane lands on the Compliance queue with only that entry, and the demo operator lands on the Demo page, which offers the failure buttons and the booked-loan marks (AC-S12A-13)

### Requirement: The new screens follow the design contract and pass the layout check
Each new screen SHALL use the shared tokens and components, no hard-coded colours, currency or locale, readable focus states and labels, and SHALL pass the layout check at 390 px and 1280 px that S2 introduced (screens are shaped before they are built) (AC-S3-33, PLAN definition of done 9).

#### Scenario: AC-S3-33 the layout check passes for each new screen
- **WHEN** the layout check runs for the Booking failed queue, the failed case, the Compliance queue and the read-only case at 390 px and 1280 px
- **THEN** there is no horizontal page scroll, no text overlaps, and every control has an accessible name

### Requirement: Rule-set owners manage versions from one screen
The credit risk manager and tenant administrator SHALL see a rule-set screen that lists versions with a status badge (Draft, In review, Published, Archived) and each version's effective date with whether it is in force or scheduled, lets a maker create a draft, set or clear its effective date, edit the bands and authority limits, add an authority limit for an approver chosen by name, and submit it, lets a checker publish or reject with a reason, lets either start a rollback from an earlier version, shows the diff against the version the draft follows with approvers named and the note that changes apply to new applications only, and shows the change log, newest first and a page at a time. Approvers SHALL always be shown by name, never by id. The screen SHALL only render: data comes through `lib/queries.ts` and `lib/resources.ts`, rules for allowed actions and field checks live in pure functions in `lib/`, and hiding an action by role is cosmetic (the API still denies it). It SHALL work at phone and desktop widths and follow the design contract (LND-DEC-003, PRD 7.9, ADR-003 R4).

#### Scenario: AC-S9A-17 the version list shows badges and role-fitting actions
- **GIVEN** a Draft made by the signed-in user and an In review version made by someone else
- **WHEN** the screen loads
- **THEN** each version shows its badge, the own Draft offers Edit and Submit, the other's In review version offers Publish and Reject, and an own In review version offers neither

#### Scenario: AC-S9A-17 an API refusal is shown as a readable message
- **WHEN** the API answers 403 or 409 to an action
- **THEN** the screen shows a plain message and the list stays correct

#### Scenario: AC-S9A-17 the screen works at phone and desktop widths
- **WHEN** the screen is checked at phone width and at desktop width
- **THEN** the list, the form, the diff and the change log are readable without horizontal scrolling

#### Scenario: AC-S9A-17 other roles do not see the entry
- **WHEN** a loan officer, approver, loan ops or supervisor signs in
- **THEN** the navigation has no rule-set entry

#### Scenario: AC-S9A-25 the effective date and state are shown and the date is edited
- **GIVEN** v2 in force, v3 scheduled and an own Draft v4
- **WHEN** the screen loads and the maker sets a date on v4
- **THEN** v2 shows in force, v3 shows when it takes effect, v4 shows its date, and a date that is not in the future disables Save with a message

#### Scenario: AC-S9A-26 the change log is shown
- **GIVEN** v3 was drafted, submitted and approved
- **WHEN** the screen loads
- **THEN** a change log lists those steps newest first with who, version, time and note

#### Scenario: AC-S14A-26 the change log is read a page at a time
- **GIVEN** a change log of more than 25 steps
- **WHEN** the screen loads
- **THEN** the 25 newest steps show, newest first, with the pager; the next page shows the 25 before them

#### Scenario: AC-S9A-27 approvers are shown by name
- **GIVEN** a draft with a limit for Rina Aquino
- **WHEN** the form and the diff are shown
- **THEN** the limit is labelled Rina Aquino and no approver id appears

#### Scenario: AC-S9A-28 the maker adds a limit for an approver
- **GIVEN** an own Draft with a limit for Rina only, and a second approver in the approvers list
- **WHEN** the maker chooses the second approver by name, enters an amount and saves
- **THEN** the edit request carries both limits, and an empty or invalid amount disables Save before any request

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

### Requirement: The case view shows, grants and revokes consents
The staff UI SHALL show each consent of a case on the existing case view with its status, terms version, event trail and, on request, its text; SHALL offer a loan officer a Revoke control (with a reason field and a confirmation) on an active revocable consent and a Grant control on a consent that is not given or revoked; and SHALL, after a change, show who, when and why and a notice naming the blocked actions as the API reports them. Other roles SHALL NOT see these controls; the API decides what is allowed. The screen SHALL add no new app and SHALL keep the F1 consent summary when nothing was changed (LND-CMP-001).

#### Scenario: AC-S10B-23 a loan officer sees the right controls
- **GIVEN** a case with three active required consents and marketing and data sharing not given
- **WHEN** a loan officer opens it
- **THEN** credit check and data processing show Revoke, terms shows no control, marketing and data sharing show Grant, and an approver or loan ops opening a case they may see shows none of these

#### Scenario: AC-S10B-23 revoking asks for a reason and a confirmation
- **WHEN** the loan officer starts a revocation
- **THEN** a reason field and a confirmation are shown, and an empty or too short reason is not submitted and shows the message "Give a reason of 3 to 500 characters." (the same wording the API returns as the field error for `reason`)

#### Scenario: AC-S10B-24 the change and its effect are shown
- **GIVEN** a consent revoked by Paolo with a reason
- **WHEN** the case view is read
- **THEN** it shows the consent as revoked with Paolo, the time and the reason in its trail, and a notice naming the blocked actions

#### Scenario: AC-S10B-24 a blocked action shows the API message
- **GIVEN** a case with a revoked credit check consent
- **WHEN** a user presses a blocked action
- **THEN** the API's 409 message is shown and the page keeps working

#### Scenario: AC-S10B-24 granting again clears the notice
- **GIVEN** a case with a revoked consent and the blocked-actions notice
- **WHEN** the loan officer grants the consent again
- **THEN** the consent shows active, its trail has the new grant and the notice is gone

#### Scenario: AC-S10B-25 nothing changes without a change
- **GIVEN** a case where no consent was granted or revoked
- **WHEN** the case view is rendered at phone and at desktop width
- **THEN** the F1 consent summary reads as before and no horizontal scroll appears

#### Scenario: AC-S10B-23 the reason field is focused when the revoke dialog opens
- **WHEN** the loan officer opens the revoke dialog
- **THEN** the keyboard focus is in the reason field, so the reason can be typed at once

### Requirement: The Compliance page lists consent records
The staff UI SHALL show Compliance a "Consent records" list on the existing Compliance page with filters for status and type, an empty state and the API's error messages, without adding a navigation entry and without showing the list to any other role. It SHALL work at phone and desktop widths (LND-CMP-001, PRD Compliance navigation "Consent records").

#### Scenario: AC-S10B-29 Compliance sees the list and filters it
- **GIVEN** consent records across cases, one revoked
- **WHEN** Compliance opens the Compliance page and filters by status "revoked"
- **THEN** the list shows only the revoked record with its reason, type, version and the time and actor of the change

#### Scenario: AC-S10B-29 navigation is unchanged and other roles see nothing
- **WHEN** each role's navigation and the Compliance page are rendered
- **THEN** Compliance still has the single entry to the Compliance page, and no other role is offered the consent records list

#### Scenario: AC-S10B-29 empty and error states
- **WHEN** no record matches the filters, or the API answers with an error
- **THEN** the page shows an empty state or the error message and keeps working at phone and desktop width

#### Scenario: AC-S10B-29 the filters can be cleared
- **GIVEN** a status or type filter is set
- **WHEN** Compliance presses "Clear filters"
- **THEN** both filters return to "Any" and the whole list shows again, and the button is not offered while no filter is set

### Requirement: The case view has a Documents panel
The staff case view SHALL show a Documents panel to the roles that may read documents: the checklist with each row's status (Missing, Received, Verified, Rejected with its reason), the "x of y verified" summary, every version with its size, uploader, time and retain-until date, an Additional documents list with the same versions, downloads and actions, a download for each version, and the scan result labelled "Simulated". On a proof of income version that has an income check, the panel SHALL show the stated income, the declared income, the difference, a chip in words (Matches, Income mismatch, Could not be read, OCR unavailable) and the label "Simulated", and SHALL label the check of the latest version "Latest". When the check is not a match, the panel SHALL show one line saying what to do next (for a mismatch, that the stated income differs from the declared income by more than the tolerance and the document must be checked before it is verified), SHALL give the Verify action outline weight instead of primary weight, and SHALL let the loan officer upload a new version from the row. The loan officer SHALL also see an upload control with a type choice, and verify and reject actions (reject asks for a reason). The panel SHALL load its data only when opened, SHALL work at phone and desktop widths without horizontal scrolling or hidden actions, and SHALL show API errors as readable messages. Components render only: data comes through `lib/queries.ts` and `lib/resources.ts`, and screen logic is in pure functions in `lib/`.

#### Scenario: AC-S5A-22 the officer sees the checklist and can upload and verify
- **GIVEN** the loan officer opens a case with a Missing valid ID row
- **WHEN** they open the Documents panel, upload a PDF as valid ID and verify it
- **THEN** the row moves from Missing to Received to Verified, the version shows its size and a "Simulated" scan label

#### Scenario: AC-S5A-22 other roles see the panel read-only
- **GIVEN** loan ops opens a case that is Offer accepted or later
- **WHEN** they open the Documents panel
- **THEN** it shows the checklist, versions and downloads, and no upload, verify or reject control

#### Scenario: AC-S5A-22 a refused upload is explained
- **GIVEN** the loan officer picks a text file
- **WHEN** the API refuses it with 422
- **THEN** the panel shows the readable message and the list is unchanged

#### Scenario: AC-S5A-22 the panel fits phone and desktop widths
- **GIVEN** the panel is open at 375 px and at 1280 px
- **WHEN** the layout check runs
- **THEN** nothing scrolls horizontally and every action is reachable

#### Scenario: AC-S5B-17 the panel shows the income check
- **GIVEN** a proof of income whose check is a mismatch (stated 120,000.00, declared 90,000.00)
- **WHEN** a permitted user opens the Documents panel
- **THEN** the proof of income row shows 120,000.00, 90,000.00, a difference of +30,000.00, the chip "Income mismatch" and the label "Simulated", and the same block fits at 375 px and at 1280 px without horizontal scroll

#### Scenario: AC-S5B-17 a flagged check says what to do next
- **GIVEN** a proof of income whose check is a mismatch, and another whose check matches
- **WHEN** the loan officer opens the Documents panel
- **THEN** the mismatch row shows "The stated income differs from the declared income by more than 10%. Check the document before you verify it.", Verify at outline weight and an "Upload a new version" control; the matching row shows none of these and keeps Verify at primary weight

#### Scenario: AC-S5B-17 not read and unavailable are explained in words
- **GIVEN** proofs of income whose checks are "not read" and "unavailable"
- **WHEN** a permitted user opens the Documents panel
- **THEN** one shows "Could not be read" and the other "OCR unavailable", each with the label "Simulated", and the verify and reject actions are unchanged

### Requirement: The Booking failed screen shows the reconciliation report
The Booking failed screen (`/booking-failed`), which loan ops and the supervisor open, SHALL show a Reconciliation section below the queue: the "Simulated" label and the sentence that it checks our own records and not the core; the number of cases checked, consistent and with differences; each case with differences as a row with its findings in plain words (what was expected and what was found) that opens the case; and the Booking failed summary with, for each case, its attempts, last failure reason and retry outcome. The section SHALL have its own loading, empty ("No differences found") and error (message and Try again) states, so a failing report never hides the queue and a failing queue never hides the report. It SHALL have no control that changes data, no new page and no new navigation entry, and SHALL work at phone and desktop widths with no horizontal page scroll. It reads through `lib/queries.ts` and `lib/resources.ts`, and the BFF allow-list has the route (LND-BKG-005).

#### Scenario: AC-S6C-16 the section shows the figures and the differences
- **GIVEN** the report has 5 cases checked, 4 consistent and one case with `DISBURSEMENT_MISMATCH`
- **WHEN** Marco opens the Booking failed screen
- **THEN** the section shows the Simulated label, "5 checked, 4 consistent, 1 with differences", the case with its finding in words and a link that opens it

#### Scenario: AC-S6C-16 the retry outcome is shown
- **GIVEN** the summary has one case booked after retry and one still failed
- **WHEN** Marco opens the screen
- **THEN** each case shows its attempts, its last failure reason and "Booked after retry" or "Still failed"

#### Scenario: AC-S6C-16 no differences and no data say so
- **GIVEN** the report has cases checked and no difference, or no booking case at all
- **WHEN** the screen loads
- **THEN** it reads "No differences found" (with zero counts when there is no booking case), and no table or list is drawn

#### Scenario: AC-S6C-16 one failing request does not hide the other
- **GIVEN** the report request fails with a readable message while the queue loads
- **WHEN** the screen shows
- **THEN** the queue is shown, the section shows the message with Try again, and the same holds in reverse when the queue fails

#### Scenario: AC-S6C-16 the supervisor sees the section too
- **WHEN** Ella opens the Booking failed screen
- **THEN** the section is shown, and a role that cannot open the screen does not reach it (unchanged)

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

