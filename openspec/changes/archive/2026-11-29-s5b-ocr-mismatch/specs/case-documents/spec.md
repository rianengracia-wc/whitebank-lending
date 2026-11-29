## MODIFIED Requirements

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
