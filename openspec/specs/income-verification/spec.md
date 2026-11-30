# income-verification Specification

## Purpose
Reads the stated monthly income of a proof of income with a SIMULATED OCR, compares it with the declared income, and raises the referral trigger RF_INCOME_MISMATCH on a mismatch, with one append-only income check per version, case-history entries and a flag on the Documents panel.
## Requirements
### Requirement: A simulated OCR reads the stated income of a proof of income
The system SHALL, after a proof of income version is stored, read it through the OCR port, which has a deterministic SIMULATED adapter: the first line `MONTHLY-INCOME: <amount>` (digits, optional thousands commas, optional 1 or 2 decimals) is the stated monthly income; a file without such a line, or with a value that is not an amount, is not read. Only proof of income is read; valid ID, bank statement, employment certificate and other uploads SHALL create no check. Every result SHALL carry `simulated: true`. The OCR call goes through the integration service (timeout and bounded retry, ADR-006). The upload answer SHALL be unchanged: a read never makes an upload fail.

#### Scenario: AC-S5B-01 a proof of income is read after it is stored
- **GIVEN** an open case whose applicant declares PHP 90,000.00 a month
- **WHEN** the loan officer uploads a proof of income containing `MONTHLY-INCOME: 90,000.00`
- **THEN** the answer is 201 with the usual shape, and the documents view shows on that version an income check with stated income 90,000.00, declared income 90,000.00, difference 0.00 and `simulated: true`

#### Scenario: AC-S5B-02 other document types are not read
- **GIVEN** an open case
- **WHEN** the loan officer uploads a valid ID, a bank statement and an other document, each containing an income line
- **THEN** each is stored as in S5a and no income check exists for any of them

#### Scenario: AC-S5B-07 a file with no readable income is "not read"
- **GIVEN** an open Auto-approved case
- **WHEN** the loan officer uploads a proof of income with no income line, and another with `MONTHLY-INCOME: abc`
- **THEN** both checks are "not read", no trigger is raised, the status is unchanged, and the officer can still verify or reject each document

### Requirement: A stated income differing by more than 10% is a mismatch
The system SHALL compare the stated monthly income with the applicant's declared monthly income using decimal arithmetic and SHALL call it a mismatch when the two differ by more than 10% of the declared income, above or below; a difference of exactly 10% is a match. The check records the outcome, stated income, declared income, the signed difference, the time and `simulated: true`.

#### Scenario: AC-S5B-03 the 10% boundary
- **GIVEN** an applicant declaring PHP 90,000.00
- **WHEN** proofs of income stating 99,000.00, 81,000.00, 99,000.01 and 80,999.99 are uploaded to four such cases
- **THEN** the first two checks are "matches" with no trigger and an unchanged status, and the last two are "mismatch"

### Requirement: A mismatch raises the referral trigger RF_INCOME_MISMATCH
The system SHALL raise the referral trigger RF_INCOME_MISMATCH (a system reason code with staff text, not part of any rule set) when a check is a mismatch. An Auto-approved case SHALL become Referred, with one case-history entry from Auto-approved to Referred by the actor system; the trigger is then its primary trigger, and the case SHALL appear in the loan officer's referral queue and not in the approver's or loan ops' lists. A case that is already Referred SHALL keep its status, and the trigger SHALL be listed after the triggers its decision named, so the decision's primary trigger does not change. A case that is Recommended, Approved, Escalated, Offer accepted, Pending booking approval or Booking failed SHALL keep its status and show the flag, and nothing SHALL be blocked. The decision record SHALL never be written, and its replay SHALL still match the stored outcome and triggers. A later version that matches SHALL NOT clear a raised trigger or take the case back.

#### Scenario: AC-S5B-04 an Auto-approved case becomes Referred
- **GIVEN** Maria's case is Auto-approved and she declares PHP 90,000.00
- **WHEN** the loan officer uploads a proof of income stating PHP 120,000.00
- **THEN** the case is Referred, the history shows one entry from Auto-approved to Referred by system, the primary trigger is RF_INCOME_MISMATCH with its staff text, the loan officer's referral queue lists it with that trigger, and the approver and loan ops lists do not

#### Scenario: AC-S5B-04 the officer continues through the S2 flow
- **GIVEN** the case just referred by an income mismatch
- **WHEN** the loan officer records a recommendation
- **THEN** the case becomes Recommended exactly as for any referred case

#### Scenario: AC-S5B-05 a Referred case keeps its status and primary trigger
- **GIVEN** Joel's case is Referred with RF_THIN_FILE as primary trigger
- **WHEN** a proof of income with a mismatch is uploaded
- **THEN** the status is Referred, the triggers read RF_THIN_FILE, RF_AMOUNT_ABOVE_LIMIT, RF_INCOME_MISMATCH with RF_THIN_FILE primary, the stored decision record is unchanged, and its replay matches the stored outcome and triggers

#### Scenario: AC-S5B-06 a later case is flagged but not moved
- **GIVEN** cases that are Recommended, Approved, Escalated, Offer accepted, Pending booking approval and Booking failed
- **WHEN** a proof of income with a mismatch is uploaded to each
- **THEN** each shows the flag and has one history entry, its status is unchanged, and an approval or booking step that was allowed is still allowed

#### Scenario: AC-S5B-09 a later matching version does not clear the trigger
- **GIVEN** a case referred by a mismatch on version 1
- **WHEN** version 2 of the proof of income matches
- **THEN** version 1 still shows its mismatch, version 2 shows "matches" and is the current check, the case is still Referred and RF_INCOME_MISMATCH is still listed

#### Scenario: AC-S5B-10 two mismatching uploads at once refer the case once
- **GIVEN** an Auto-approved case
- **WHEN** two mismatching proofs of income are uploaded at the same time
- **THEN** both checks are stored, one per version, the case is Referred, and the history has exactly one entry from Auto-approved to Referred

### Requirement: The OCR can fail without losing the upload
The system SHALL give the OCR port an `ocr` failure switch (modes off, outage, timeout and malformed), changed only through the dev-only simulator endpoint by the demo operator in demo mode (ADR-002 R3, R5), and listed in `GET /dev/simulators` beside the existing switches. When the OCR cannot be reached after the bounded retries, or answers with a malformed reply, the upload SHALL still be stored and answer 201, the check SHALL be "unavailable", and no trigger SHALL be raised.

#### Scenario: AC-S5B-08 an unreachable OCR leaves the upload stored
- **GIVEN** the `ocr` switch is set to outage (and likewise timeout or malformed)
- **WHEN** the loan officer uploads a proof of income
- **THEN** the answer is 201, the version is stored, the OCR was attempted 3 times for outage and timeout and once for malformed (a malformed reply is not retried, ADR-006), the check is "unavailable", the status is unchanged and no trigger is raised

#### Scenario: AC-S5B-08 the switch is set only by the demo operator
- **GIVEN** demo mode is on
- **WHEN** the demo operator sets `ocr` to outage, and anyone else, or a call with demo mode off, tries the same
- **THEN** the operator's call shows in `GET /dev/simulators` with the other four switches unchanged, and the others are refused

### Requirement: Every version has its own check and the latest is current
The system SHALL read each proof of income version on its own, keep every version's check readable on that version, and treat the check of the latest version as the case's current income check.

#### Scenario: AC-S5B-09 each version keeps its check
- **GIVEN** version 1 stating 90,000.00 and version 2 stating 120,000.00 for a declared 90,000.00
- **WHEN** the loan officer reads the documents
- **THEN** version 1 shows "matches", version 2 shows "mismatch" and is the current check

### Requirement: Checks are append-only and never touch the decision
The system SHALL store income checks append-only: no endpoint SHALL edit or delete one, and the database SHALL refuse UPDATE and DELETE on them (ADR-005). A check SHALL NOT modify a decision record.

#### Scenario: AC-S5B-11 no change to a check
- **GIVEN** a stored income check
- **WHEN** a client sends PUT, PATCH or DELETE for it, and a direct UPDATE or DELETE is attempted on the database
- **THEN** each is refused and the check is unchanged

### Requirement: Income checks are visible with the documents, with no new route
The system SHALL return the income check inside the existing documents view, to the roles and cases of the documents view (loan officer: every case; approver: once recommended; loan ops and supervisor: from Offer accepted; Compliance and the demo operator get 403; an unknown case gets 404). No new route SHALL exist, and the S5a route list SHALL be unchanged.

#### Scenario: AC-S5B-12 role and case visibility apply to checks
- **GIVEN** a case with a proof of income whose check is a mismatch
- **WHEN** the loan officer, an approver before and after recommendation, loan ops, Compliance and the demo operator ask for its documents
- **THEN** the same roles that get the documents get the check, the others get 403, and an unknown case gets 404

### Requirement: Each check is recorded in the case history without figures
The system SHALL append one case-history entry per check by the actor `system`, with the action `income_check_matched`, `income_check_mismatch`, `income_check_not_read` or `income_check_unavailable`, a note of `{documentType, version}` only, and `simulated: true`. The status before and after SHALL be equal, except for the entry that refers an Auto-approved case. An entry SHALL NOT hold the stated or declared income, a file name or file content.

#### Scenario: AC-S5B-13 one entry per check, no figures
- **GIVEN** a case receiving a matching, a mismatching, an unreadable and an unavailable proof of income in turn
- **WHEN** its history is read
- **THEN** it shows four `income_check_*` entries by system with `{documentType, version}`, labelled simulated, none holding an income figure, file name or content

### Requirement: Simulated results are labelled and nothing sensitive is logged
The income check SHALL carry `simulated: true` in the API and the screen SHALL show "Simulated" next to the extracted figure. Extracted income figures and file content SHALL NOT be written to logs.

#### Scenario: AC-S5B-14 the check is labelled simulated
- **GIVEN** a stored income check
- **WHEN** it is read through the API and shown in the Documents panel
- **THEN** the API has `simulated: true` and the panel shows "Simulated" beside the stated figure

#### Scenario: AC-S5B-15 figures and content stay out of logs
- **GIVEN** a proof of income stating an identifiable figure
- **WHEN** it is uploaded and read and the request log is read
- **THEN** the log holds neither the figure nor the content

### Requirement: F1, F2, F6 and S5a behaviour is unchanged when no proof of income is read
A case without a proof of income upload SHALL behave exactly as before this change.

#### Scenario: AC-S5B-16 the earlier suites pass unedited
- **GIVEN** the F1, F2, F6 (compliance) and S3 acceptance suites as they were before this change
- **WHEN** they run after this change
- **THEN** they pass without edits

