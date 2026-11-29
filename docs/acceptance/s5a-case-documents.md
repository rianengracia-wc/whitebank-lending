# S5a Case documents for staff (LND-PC-004, LND-DOC-001, LND-DOC-003, LND-DOC-006)

Priority: Must = needed for the slice to close; Should = built too, finished after the Musts. Every criterion in this file is built completely; a requirement that cannot be finished is deferred whole (see the end of this file), never left half-built.

Slice: S5a, the document part of ROADMAP S5 (post-MVP counts as MVP, see the product owner note in docs/STATUS.md). Source: PRD 6.4 (LND-DOC-001, 003, 006), 6.2 (LND-PC-004), LND-WF-006 (documents on the case view). Keys as in f1-auto-approve.md.
All scanning is SIMULATED; storage is real (the database, behind a port). S/I/U = success / invalid input / unauthorized test required.
Every requirement named here is built completely (rules, guards, screen, history entries, a test per criterion); nothing is half-built. Does not change AC-F1-*, AC-F2-* or AC-S3-* behaviour: those suites stay green and unedited (AC-S5A-21).

## Checklist per product (LND-PC-004)
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S5A-01 | A case shows the document checklist of its product, with conditions: valid ID and proof of income always; bank statement when the requested amount is above PHP 150,000.00 (PHP 150,000.00 no, PHP 150,000.01 yes); employment certificate when the applicant has under 1 year of employment on the case's stored decision inputs (no stored decision means the row is included). Every row starts as Missing. Maria (PHP 150,000.00, 5 years) sees two rows, Joel (PHP 200,000.00) sees at least three. | LND-PC-004 | n/a (S5, not in the challenge flows) | S, boundary at 150,000.00 and 150,000.01, boundary at 0 and 1 year | Must |
| AC-S5A-02 | The checklist names its version, and a case uses the version in force when the application was created (pinned, LND-PC-006), even when first opened after a later version exists; there is no editor in this slice. | LND-PC-005, 006 | n/a | S | Should |
| AC-S5A-03 | The checklist and documents are readable only by roles that can open the case (officer; approver once recommended; loan ops from Offer accepted); Compliance and the demo operator get 403; an unknown case gets 404. | LND-WF-006, ADR-003 | CH-1.2 | S, U | Must |

## Upload and validation (LND-DOC-001)
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S5A-04 | The loan officer uploads a PDF, JPEG or PNG with a document type (valid ID, proof of income, bank statement, other); it is stored as version 1 with uploader, time, size and SHA-256, and the checklist row becomes Received. | LND-DOC-001, 003 | n/a | S | Must |
| AC-S5A-05 | Invalid uploads are refused with 422, an `errors` entry naming `documentType`, `fileName` or `contentBase64` (a bad signature, bad base64, an empty file and an oversize file all name `contentBase64`), and nothing is stored: unknown type, format other than PDF/JPEG/PNG (judged by the file's content signature, not only its name or declared type), empty file, content that is not valid base64, over 5 MiB (exactly 5 MiB is accepted, one byte more is refused). | LND-DOC-001 | ES-1 | I, boundary at 5 MiB and 5 MiB + 1 byte | Must |
| AC-S5A-06 | A SIMULATED virus scan runs before anything is stored: a file containing the standard EICAR test string is refused with 422 and nothing is stored; a clean file is stored with its scan result labelled simulated. | LND-DOC-001 | ADR-002 | S, I | Must |
| AC-S5A-07 | When the simulated scan service fails (the `virus_scan` dev switch set to outage, timeout or malformed, ADR-002 R3, R5) after the bounded retries, the upload fails with 503 and nothing is stored (fail closed); the three existing switches and `GET /dev/simulators` keep working. | LND-DOC-001, ADR-006 | ES-6 | I | Should |
| AC-S5A-08 | Only the loan officer uploads; approver, loan ops, supervisor, Compliance and demo operator get 403. A closed case (Declined or Booked) refuses uploads with 409. | LND-DOC-001, ADR-003 | CH-1.2 | U, I | Must |

## Versioned immutable storage (LND-DOC-006)
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S5A-09 | Uploading the same document type again creates version 2; version 1 stays listed and its bytes are unchanged (same SHA-256). A new version never overwrites an earlier one. | LND-DOC-006 | n/a | S | Must |
| AC-S5A-10 | Two uploads of the same type at the same time end as two consecutive versions, none lost and none duplicated. | LND-DOC-006, ES-5 | ES-5 | concurrent test | Must |
| AC-S5A-11 | No endpoint edits or deletes a version, and the database refuses UPDATE and DELETE on stored versions and their content. | LND-DOC-006, ADR-005 | CH-3.4 | U, DB test | Must |
| AC-S5A-12 | A permitted role downloads the exact bytes of any version; the content returned matches the stored SHA-256. A role that cannot open the case gets 403. | LND-DOC-006 | n/a | S, U | Should |

## Checklist tracking (LND-DOC-003)
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S5A-13 | The loan officer marks the latest version of a document Verified; the row shows Verified with reviewer and time. | LND-DOC-003 | n/a | S | Must |
| AC-S5A-14 | Rejecting needs a reason of at least 10 characters; the row shows Rejected with the reason, reviewer and time. A missing or short reason is refused with 422. | LND-DOC-003 | ES-1 | S, I | Must |
| AC-S5A-15 | A review belongs to one version: a new version of the document resets the row to Received, and the earlier review stays readable on the older version. Reviewing a version that is not the latest is refused with 409. | LND-DOC-003, 006 | n/a | S, I | Must |
| AC-S5A-16 | Only the loan officer reviews; other roles get 403. There is no maker-checker on a document review (assumption). | LND-DOC-003, ADR-003 | CH-1.2 | U | Must |
| AC-S5A-17 | The checklist shows how many required rows are Verified out of the total. It is information only: it does not block a decision, an approval or booking. | LND-DOC-003 | n/a | S | Should |

## Documents outside the required checklist (LND-DOC-003)
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S5A-25 | A document of type "other", or of a type the case does not require (for example a bank statement on a PHP 150,000.00 case), is listed under Additional documents with its versions, scan result, retain-until date, download, and the same verify and reject actions and history entries as a required row; it does not count in the "x of y verified" summary. | LND-DOC-003, 001 | n/a | S, U | Must |

## Retention and case history (LND-DOC-006 second half, LND-WF-011)
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S5A-23 | A retention rule per document type is seeded configuration (valid ID, proof of income, bank statement, employment certificate 5 years; other 3 years, synthetic values). Every stored version records `retain_until` (upload time plus the rule), shown on the version in the screen. No endpoint or job removes a version, before or after `retain_until`. | LND-DOC-006 | n/a | S, I | Must |
| AC-S5A-24 | Case history gets one entry for each upload (type, version), each upload refused by the simulated virus scan or not completed because the scan service was unreachable (type only), each Verified and each Rejected (type, version, reason), with actor and time; the status before and after are equal. Entries never hold a file name or content. Stored values: `action` is `document_uploaded`, `document_upload_refused` (scan found a threat), `document_upload_failed` (scan service unreachable), `document_verified` or `document_rejected`; `note` is `{documentType, version}` plus `reason` for a rejection; `simulated` is true; the 503 and the 422 for a threat name the "simulated virus scan". | LND-WF-011, LND-DOC-003 | CH-5.4 | S | Must |

## Rules that hold everywhere
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S5A-18 | Everything simulated is labelled: the scan result carries `simulated: true` in the API and a "Simulated" label in the screen. No OCR and no extracted values exist (AC-S5A-04 stores no content-derived fields beyond size and hash). | ADR-002 | ES-6 | S, UI test | Must |
| AC-S5A-19 | File names and file content are never written to logs, and a file name is never used as a storage path (it is kept only as display text, trimmed and length-limited). | NFR security, AGENTS non-negotiables | ES-1 | S | Should |
| AC-S5A-20 | Uploading or reviewing a document does not change the application status or the decision (the history entries of AC-S5A-24 keep the status as it is). | LND-WF-006 | n/a | S | Must |
| AC-S5A-21 | The F1, F2 and S3 acceptance suites pass unedited after this slice. | n/a | n/a | existing suites | Must |
| AC-S5A-22 | The staff case view has a Documents panel (checklist, upload, versions, verify and reject) that works at phone and desktop widths, with screen logic in `lib/` and data through `lib/queries.ts` and `lib/resources.ts`. | LND-WF-006, Mechanics responsive application | CH-4 | UI test at two widths | Should |

## Scope decisions (decided by the product owner)
LND-DOC-001 and LND-PC-004 stay in scope and are labelled **Partial** in ROADMAP.md and named in docs/deferrals.md, each with one cut:
- LND-DOC-001 "from apps and backoffice": built for the backoffice (staff channel). Cut: upload from borrower apps (needs a borrower app and login). The API is channel-neutral.
- LND-PC-004 "configure": built as a seeded checklist with conditions, pinned per case. Cut: checklist configuration (an editor needs the admin console and maker-checker).

## Deferred requirements (whole requirements only)
- LND-DOC-002 OCR and mismatch flags (you said a later slice).
- LND-DOC-004 generated documents, LND-DOC-005 e-signature, LND-DOC-007 bank statement analysis.
- LND-PC-005 and LND-PC-006 editing, review, publish and rollback of configuration under maker-checker: not built for any configuration in the MVP (config is seeded and versioned). Documents use the same seeded-and-pinned pattern.
- LND-WF-007 information requests to the borrower and LND-INT-010 email and file intake (borrower and partner channels; no borrower login).
- LND-BKG-001 pre-booking checklist gating.
Note: LND-PC-004's example "self-employed" needs an employment-type field the application does not have; the conditions built are amount and employment years, both from data the system holds.

## How this connects to F1, F2 and F6
The loan officer attaches and reviews documents on the same case the F1 (Maria, auto-approved), F2 (Joel, referred, counter-offer) and F6 (Ramon, sanctions decline) flows run on. Documents never change a case's status, decision, approval or booking, so those flows behave exactly as before and their suites stay unedited. A history entry per document action shows in the case history next to the flow's own entries. Compliance gets no document access, so Ramon's escalated case reveals nothing new; the checklist depends on the requested amount and the stored decision inputs, so Joel (PHP 200,000.00) shows more rows than Maria. A hook after a stored upload (design decision 13) is where S5b (OCR with mismatch flags, LND-DOC-002) attaches.
