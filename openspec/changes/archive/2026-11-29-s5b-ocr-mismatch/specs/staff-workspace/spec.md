## MODIFIED Requirements

### Requirement: Case view explains the case in plain words
The case view SHALL show the status in words (Auto-approved, Referred, Recommended, Approved, Escalated, Declined, Offer accepted, Pending booking approval or Booked), the decision outcome with reason codes labelled "simulated", the offer, and the history, and SHALL use borrower-safe wording for a decline. For a referred case it SHALL show the primary referral trigger first. A trigger raised after the decision (RF_INCOME_MISMATCH) SHALL be listed with its staff text in the decision area, after the decision's own reason codes, labelled as raised from a document check.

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

### Requirement: The loan officer works referred cases from a queue
The staff UI SHALL give the loan officer a referral queue listing each referred case with applicant, amount over tenor, primary trigger, a status chip and the time since referral, and SHALL show the referral SLA target of one business day with the elapsed time on the case as information only (LND-WF-002, LND-WF-003, Partial: no breach alerts). The queue SHALL name RF_INCOME_MISMATCH in words ("Income does not match the payslip") when it is a case's trigger.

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
