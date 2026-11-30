# case-documents Specification

## Purpose
Gives staff a per-product document checklist for every case, validated and simulated-virus-scanned uploads, review tracking (received, verified, rejected with a reason) and versioned, immutable storage with a retention date per version, so a case's documents are traceable and never overwritten.
## Requirements
### Requirement: Each case shows the document checklist of its product
The system SHALL show on every case a document checklist resolved from the product's seeded checklist (LND-PC-004): valid ID and proof of income always; bank statement only when the requested amount is above PHP 150,000.00; employment certificate only when the case's stored decision inputs show under 1 year of employment (a case with no stored decision includes it). Every row SHALL start as Missing. The checklist SHALL name its version, and a case SHALL use the version in force when the application was created (the latest version created at or before that time, the earliest if none), so a later version never changes an open case (LND-PC-006). There is no editor for checklists.

#### Scenario: AC-S5A-01 the checklist depends on the requested amount
- **GIVEN** applications for PHP 150,000.00 (Maria), PHP 150,000.01 and PHP 200,000.00 (Joel)
- **WHEN** the loan officer opens the documents of each case
- **THEN** the first shows valid ID and proof of income, the other two also show bank statement, and every row is Missing

#### Scenario: AC-S5A-01 employment under one year adds the employment certificate
- **GIVEN** applicants whose stored decision inputs show 1 year and 0 years of employment
- **WHEN** the loan officer opens the documents of each case
- **THEN** only the case with 0 years shows an employment certificate row

#### Scenario: AC-S5A-02 a case uses the checklist version in force at its creation
- **GIVEN** a case created while checklist v1 was in force, a checklist v2 added afterwards, and a second case created after v2
- **WHEN** the loan officer opens the documents of both cases, even when the first was opened for the first time after v2 existed
- **THEN** the first names v1 and lists the v1 rows and the second names v2

### Requirement: Documents are visible only to roles that can open the case
The system SHALL let the loan officer, the approver, loan ops and the loan ops supervisor read a case's checklist, versions and content only when they may open that case (loan officer: every case; approver: once recommended; loan ops and supervisor: from Offer accepted). Compliance and the demo operator SHALL get 403, and an unknown case SHALL get 404.

#### Scenario: AC-S5A-03 role and case visibility apply to documents
- **GIVEN** a Submitted application with an uploaded document
- **WHEN** the loan officer, an approver, loan ops, Compliance and the demo operator each ask for its documents
- **THEN** the loan officer gets them, the approver and loan ops get 403 until the case is visible to them, Compliance and the demo operator get 403, and an unknown case id gets 404

### Requirement: The loan officer uploads a document with a type
The system SHALL let the loan officer upload a file of type PDF, JPEG or PNG with a document type (valid ID, proof of income, bank statement or other) to an open case. The first upload of a type SHALL be stored as version 1 with the uploader, time, size and SHA-256, and the checklist row SHALL become Received. The stored version record SHALL hold no value extracted from the content; a proof of income is read afterwards by the simulated OCR of the income-verification capability, which keeps its result in its own check record, and no other document type is read.

#### Scenario: AC-S5A-04 a valid upload becomes version 1 and the row is Received
- **GIVEN** an open case with a Missing valid ID row
- **WHEN** the loan officer uploads a PDF as valid ID
- **THEN** the answer is 201 with version 1, the uploader, size and SHA-256, and the valid ID row is Received

#### Scenario: AC-S5A-18 nothing is extracted from the content
- **GIVEN** a stored version, including one of a proof of income that was read by the simulated OCR
- **WHEN** its record is read
- **THEN** it holds only the type, name, media type, size, hash, scan result, uploader and time, with no extracted value; the extracted figure appears only in the income check beside it

### Requirement: Invalid uploads are refused and nothing is stored
The system SHALL refuse with 422, and store nothing, an upload with an unknown document type, a format other than PDF, JPEG or PNG (judged by the file's content signature, not only its name or declared type), an empty file, content that is not valid base64, or a size above 5 MiB. A file of exactly 5 MiB SHALL be accepted.

#### Scenario: AC-S5A-05 invalid uploads are refused with 422
- **GIVEN** an open case
- **WHEN** the loan officer uploads an unknown type, a text file named `scan.pdf`, an empty file, invalid base64, and a file of 5 MiB plus one byte
- **THEN** each answer is 422 naming the field, and the document list is unchanged

#### Scenario: AC-S5A-05 a file of exactly 5 MiB is accepted
- **GIVEN** an open case
- **WHEN** the loan officer uploads a valid PDF of exactly 5 MiB
- **THEN** it is stored as a version

### Requirement: A simulated virus scan runs before anything is stored
The system SHALL scan every upload through the virus-scan port before storing it. The scan is SIMULATED: a file containing the standard EICAR test string SHALL be refused with 422 and nothing stored; a clean file SHALL be stored with its scan result marked simulated. When the scan service cannot be reached after the bounded retries (ADR-006), the upload SHALL fail with 503 and nothing SHALL be stored.

#### Scenario: AC-S5A-06 an infected file is refused
- **GIVEN** an open case
- **WHEN** the loan officer uploads a PDF whose content contains the EICAR test string
- **THEN** the answer is 422 saying the simulated virus scan found a threat, and nothing is stored

#### Scenario: AC-S5A-06 a clean file carries a simulated scan result
- **GIVEN** an open case
- **WHEN** the loan officer uploads a clean PDF
- **THEN** the stored version shows scan verdict clean and `simulated: true`

#### Scenario: AC-S5A-07 an unreachable scanner fails closed
- **GIVEN** the `virus_scan` switch is set to outage (and likewise timeout or malformed)
- **WHEN** the loan officer uploads a clean PDF
- **THEN** the answer is 503, the scan was attempted the bounded number of times, and nothing is stored

### Requirement: Only the loan officer uploads, and only to an open case
The system SHALL refuse an upload with 403 from every role except the loan officer, and with 409 when the application is Declined or Booked.

#### Scenario: AC-S5A-08 other roles cannot upload
- **GIVEN** an open case
- **WHEN** an approver, loan ops, the supervisor, Compliance or the demo operator uploads a document
- **THEN** each answer is 403 and nothing is stored

#### Scenario: AC-S5A-08 a closed case refuses uploads
- **GIVEN** a Declined case and a Booked case
- **WHEN** the loan officer uploads a document to each
- **THEN** each answer is 409 and nothing is stored

### Requirement: Storage is versioned and immutable
The system SHALL store each upload as a new version: the same document type uploaded again becomes version n+1 and every earlier version SHALL stay listed with its bytes unchanged. No endpoint SHALL edit or delete a version, and the database SHALL refuse UPDATE and DELETE on stored versions and their content (LND-DOC-006, ADR-005). Two uploads of the same type at the same time SHALL end as two consecutive versions.

#### Scenario: AC-S5A-09 a new upload is a new version
- **GIVEN** a valid ID uploaded as version 1
- **WHEN** the loan officer uploads a second file as valid ID
- **THEN** version 2 exists, version 1 is still listed, and version 1's bytes still match its SHA-256

#### Scenario: AC-S5A-10 concurrent uploads are not lost
- **GIVEN** an open case with no proof of income
- **WHEN** two proof of income uploads are sent at the same time
- **THEN** versions 1 and 2 both exist, each with its own bytes

#### Scenario: AC-S5A-11 no endpoint edits or deletes a version
- **GIVEN** a stored version
- **WHEN** a client sends PUT, PATCH or DELETE for it
- **THEN** each request is refused and the version is unchanged

#### Scenario: AC-S5A-11 the database refuses a change
- **GIVEN** a stored version and its content
- **WHEN** a direct UPDATE or DELETE is attempted on the database
- **THEN** the database rejects it and the rows are unchanged

### Requirement: Each version records how long it must be kept
The system SHALL hold a seeded retention rule per document type (valid ID, proof of income, bank statement and employment certificate 5 years; other 3 years) and SHALL record `retain_until` on every stored version as the upload time plus that rule, and show it with the version. No endpoint or job SHALL remove a version, before or after that date (LND-DOC-006).

#### Scenario: AC-S5A-23 a version records its retention date
- **GIVEN** a valid ID and an other document uploaded on the same day
- **WHEN** their versions are read
- **THEN** the valid ID shows `retain_until` five years after upload and the other document three years

#### Scenario: AC-S5A-23 nothing removes a version
- **GIVEN** a stored version with its `retain_until`
- **WHEN** a client tries to delete it through the API, or a direct DELETE is attempted on the database
- **THEN** both are refused and the version is still listed (nothing removes a version, before or after its retention date; there is no purge)

### Requirement: Document actions are recorded in the case history
The system SHALL append one case-history entry for each upload, each upload refused by the simulated virus scan, each upload not completed because the scan service was unreachable, each Verified and each Rejected, with the actor, time, document type and version (and the reason for a rejection); the status before and after SHALL be equal. An entry SHALL NOT hold a file name or file content.

#### Scenario: AC-S5A-24 an unreachable scanner leaves a history entry
- **GIVEN** the `virus_scan` switch is set to outage
- **WHEN** the loan officer uploads a clean PDF
- **THEN** the upload fails with 503, nothing is stored, and the history shows one entry naming the type with equal before and after status

#### Scenario: AC-S5A-24 each document action leaves a history entry
- **GIVEN** an open case
- **WHEN** the loan officer uploads a clean PDF, uploads an EICAR file, verifies the first and rejects a later version with a reason
- **THEN** the history shows four entries in order with actor, time, type, version and reason where given, each with equal before and after status, and none holds a file name or content

### Requirement: Documents outside the required checklist are listed and reviewable
The system SHALL list under Additional documents every document of type other, and every document of a type the case does not require, with its versions, scan result, retain-until date and download, and SHALL let the loan officer verify or reject it with the same rules and history entries as a required row. These documents SHALL NOT count in the "x of y verified" summary.

#### Scenario: AC-S5A-25 an extra document is listed, reviewable and not counted
- **GIVEN** a PHP 150,000.00 case with a bank statement and an other document uploaded
- **WHEN** the loan officer reads the documents, verifies the bank statement and rejects the other document with a reason
- **THEN** both appear under Additional documents with their status, the summary still counts only the two required rows, and the history shows both reviews

### Requirement: A permitted role can download any version
The system SHALL return the exact bytes of any version to a role that may read the case's documents, with the stored SHA-256, media type and name.

#### Scenario: AC-S5A-12 the downloaded bytes match the stored hash
- **GIVEN** a stored version
- **WHEN** a permitted role downloads it
- **THEN** the bytes equal the uploaded bytes and their SHA-256 equals the stored one

#### Scenario: AC-S5A-12 a role that cannot open the case cannot download
- **GIVEN** a stored version on a case the approver cannot open yet
- **WHEN** the approver asks for its content
- **THEN** the answer is 403

### Requirement: The loan officer verifies or rejects a version
The system SHALL let the loan officer mark the latest version of a document Verified, or Rejected with a reason of at least 10 characters, and SHALL show the reviewer and time. A review SHALL belong to one version: a new version SHALL reset the row to Received and the earlier review SHALL stay readable on the older version. Reviewing a version that is not the latest SHALL be refused with 409. Only the loan officer reviews; there is no maker-checker on a document review.

#### Scenario: AC-S5A-13 verify the latest version
- **GIVEN** a Received valid ID row
- **WHEN** the loan officer marks the latest version Verified
- **THEN** the row shows Verified with the reviewer and time

#### Scenario: AC-S5A-14 reject needs a reason
- **GIVEN** a Received proof of income row
- **WHEN** the loan officer rejects it with no reason, then with 5 characters, then with a reason of at least 10
- **THEN** the first two answers are 422 and the third shows the row Rejected with the reason

#### Scenario: AC-S5A-15 a new version resets the row and keeps the old review
- **GIVEN** a Rejected version 1 of proof of income
- **WHEN** the loan officer uploads version 2
- **THEN** the row shows Received, version 1 still shows its rejection, and reviewing version 1 again is refused with 409

#### Scenario: AC-S5A-16 other roles cannot review
- **GIVEN** a Received document
- **WHEN** an approver, loan ops, the supervisor, Compliance or the demo operator reviews it
- **THEN** each answer is 403 and the row is unchanged

### Requirement: The checklist summary is information only
The system SHALL show how many required rows are Verified out of the total. It SHALL NOT block a decision, an approval or a booking.

#### Scenario: AC-S5A-17 the summary counts verified rows and blocks nothing
- **GIVEN** a Joel case with one of three required rows Verified
- **WHEN** the loan officer reads the documents and the case is then recommended and approved
- **THEN** the summary reads 1 of 3 verified and the approval is not refused for missing documents

### Requirement: Documents do not change the case, and nothing sensitive is logged
Uploading or reviewing a document SHALL NOT change the application status or the decision, with one exception: the income check of a proof of income that is a mismatch moves an Auto-approved case to Referred (income-verification). A document review SHALL never change either. File names and file content SHALL NOT be written to logs, and a file name SHALL NOT be used as a storage path; it is kept only as display text, trimmed and limited in length. F1, F2 and S3 behaviour SHALL be unchanged.

#### Scenario: AC-S5A-20 documents leave the status alone
- **GIVEN** a Referred case
- **WHEN** the loan officer uploads and verifies a document
- **THEN** the status is still Referred and the decision record is unchanged

#### Scenario: AC-S5A-20 a review never changes the status
- **GIVEN** an Auto-approved case with a proof of income that matched
- **WHEN** the loan officer verifies and then rejects it
- **THEN** the status is still Auto-approved and the decision record is unchanged

#### Scenario: AC-S5A-19 names and content stay out of logs and paths
- **GIVEN** an upload named `../../secret id card.pdf` with identifiable content
- **WHEN** it is stored and the request log is read
- **THEN** the log holds neither the name nor the content, and the storage key contains no part of the name

#### Scenario: AC-S5A-21 F1, F2 and S3 suites are unchanged
- **GIVEN** the F1, F2 and S3 acceptance suites as they were before this change
- **WHEN** they run after this change
- **THEN** they pass without edits

### Requirement: The new routes are closed unless guarded
The four document routes (`GET /applications/{id}/documents`, `POST /applications/{id}/documents`, `GET /applications/{id}/documents/{versionId}/content`, `POST /applications/{id}/documents/{versionId}/review`) SHALL each need a valid token and a role, and the exact route list SHALL be asserted by a test (ADR-003 R1).

#### Scenario: AC-S5A-03 the new routes without a token are 401
- **WHEN** each document route is called without a token
- **THEN** each answers 401, and the route list test lists the four routes with their roles

