# S5b OCR with income mismatch flag (LND-DOC-002, LND-DEC-006 income-mismatch trigger)

Priority: Must = needed for the slice to close; Should = built too, finished after the Musts. Every criterion in this file is built completely; a requirement that cannot be finished is deferred whole (see the end of this file), never left half-built.

Slice: S5b, the OCR part of ROADMAP S5 (post-MVP counts as MVP, see docs/STATUS.md). Source: PRD 6.4 (LND-DOC-002), 6.5 (LND-DEC-006, "declared vs verified income mismatch"), flow F3 steps 2 and 3. Builds on S5a (docs/acceptance/s5a-case-documents.md): the upload, the versions and the `DocumentStoredHooks` attachment point. Keys as in f1-auto-approve.md.
The OCR is SIMULATED (ADR-002): a deterministic adapter reads a marker line from the file; storage of results is real. S/I/U = success / invalid input / unauthorized test required.
Every requirement named here is built completely (rules, guards, screen, history entries, a test per criterion); nothing is half-built. Does not change AC-F1-*, AC-F2-*, AC-CMP-* or AC-S3-* behaviour: those suites stay green and unedited (AC-S5B-16).

## Simulated format and rule (read this before the criteria)
- **What the simulated OCR reads.** In a proof of income upload, the line `MONTHLY-INCOME: <amount>` (digits, optional thousands commas, optional 1 or 2 decimals, for example `MONTHLY-INCOME: 90,000.00`) is the stated monthly income. The first such line counts. A file with no such line, or a value that is not an amount, is "not read".
- **Declared income** is the applicant's monthly income on the application.
- **Mismatch rule** (assumption A-S5B-1, decimal arithmetic): it is a mismatch when the stated income differs from the declared income by more than 10% of the declared income, in either direction. Exactly 10% is a match. Maria declares 90,000.00: 99,000.00 and 81,000.00 match, 99,000.01 and 80,999.99 mismatch.
- **Only proof of income is read.** Other document types are stored exactly as in S5a and are not read.

## Extraction (LND-DOC-002)
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S5B-01 | After a proof of income version is stored, a SIMULATED OCR reads it and stores one income check for that version: outcome (matches, mismatch, not read, unavailable), stated income, declared income, the difference, `simulated: true`, time. The upload answer is unchanged (201, same shape); the check is read through the existing documents view, on the version. | LND-DOC-002 | F3.2 | S | Must |
| AC-S5B-02 | Only proof of income is read: valid ID, bank statement, other and employment certificate uploads create no check and behave exactly as in S5a. | LND-DOC-002 | n/a | S | Must |
| AC-S5B-03 | A stated income within 10% of the declared income is a match: no trigger, the status is unchanged, the check shows "matches". Boundaries: exactly 10% above and below match; 0.01 beyond mismatches. | LND-DEC-006 | F3.2 | S, boundary on both sides | Must |
| AC-S5B-07 | A file with no readable income line, or a value that is not an amount, gives the outcome "not read": no trigger, the status is unchanged, the check shows "could not be read" and the officer can still verify or reject the document by eye. | LND-DOC-002 | ES-1 | I | Must |
| AC-S5B-08 | When the simulated OCR service fails (the `ocr` dev switch set to outage, timeout or malformed, ADR-002 R3, R5) after the bounded retries (ADR-006: 3 attempts for outage and timeout, 1 for malformed, which is not retried), the upload is still stored and answers 201 (the file was scanned and kept; OCR is an aid, not a gate), the check is stored as "unavailable", no trigger is raised, and the three existing switches, `virus_scan` and `GET /dev/simulators` keep working with `ocr` listed. | LND-DOC-002, ADR-006 | ES-6 | I | Must |
| AC-S5B-09 | Uploading proof of income again creates a new version that is read on its own. Every version keeps its own check, readable on that version; the latest version's check is the case's current income check. A later version that matches shows "matches" and does not take the case back from Referred (the earlier mismatch stays in the history). | LND-DOC-002, 006 | n/a | S | Must |

## Referral trigger (LND-DEC-006 income mismatch, S2 referral flow)
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S5B-04 | A mismatch on an Auto-approved case makes it Referred with one case-history entry (from Auto-approved to Referred, actor system, labelled simulated). The case carries the trigger RF_INCOME_MISMATCH with staff text, shows it as its primary trigger, appears in the loan officer's referral queue with that trigger, and does not appear in the approver's or loan ops' lists. The officer then recommends it through the existing S2 flow. | LND-DEC-006, LND-WF-002 | F3.3 | S, U | Must |
| AC-S5B-05 | A mismatch on a case that is already Referred leaves the status as it is and adds RF_INCOME_MISMATCH after the triggers the decision already named, so the decision's primary trigger does not change. The decision record is not modified and its replay still matches the stored outcome and triggers. | LND-DEC-006, LND-NFR-011 | F3.3 | S | Must |
| AC-S5B-06 | A mismatch on a case that has gone further (Recommended, Approved, Escalated, Offer accepted, Pending booking approval, Booking failed) records the check, shows the flag and writes the history entry, and does not move the case: the status is unchanged and no approval or booking is blocked. (A closed case, Declined or Booked, accepts no uploads, AC-S5A-08.) | LND-DEC-006 | n/a | S | Must |
| AC-S5B-10 | Two mismatching proof of income uploads at the same time end with both checks stored, one per version, exactly one change to Referred and exactly one "Referred" history entry. | LND-DEC-006, ES-5 | ES-5 | concurrent test | Must |
| AC-S5B-11 | Checks are append-only: no endpoint edits or deletes one and the database refuses UPDATE and DELETE on them (ADR-005). The decision record is untouched by a check. | LND-NFR-011, ADR-005 | CH-3.4 | U, DB test | Must |

## Visibility, history, labels (LND-WF-006, LND-WF-011)
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S5B-12 | The income check is readable only with the documents (same roles and case visibility as AC-S5A-03: officer, approver once recommended, loan ops from Offer accepted; Compliance and demo operator get 403, an unknown case 404). No new route exists; the route list test of S5a still lists exactly its four routes. | LND-WF-006, ADR-003 | CH-1.2 | S, U | Must |
| AC-S5B-13 | Case history gets one entry per check with the actor `system`: `income_check_matched`, `income_check_mismatch` (carries the status change when there is one), `income_check_not_read` or `income_check_unavailable`; `note` is `{documentType, version}` only (never the incomes, the file name or the content); `simulated` is true; the status before and after are equal except for AC-S5B-04. | LND-WF-011 | CH-5.4 | S | Must |
| AC-S5B-14 | Everything simulated is labelled: the check carries `simulated: true` in the API, and the screen shows "Simulated" next to the extracted figure. | ADR-002 | ES-6 | S, UI test | Must |
| AC-S5B-15 | Extracted income figures and file content are never written to logs. | NFR security, AGENTS non-negotiables | ES-1 | S | Should |
| AC-S5B-16 | The F1, F2, F6, S3 and S5a acceptance suites pass unedited after this slice. | n/a | n/a | existing suites | Must |
| AC-S5B-17 | The staff case view shows the flag: the Documents panel shows, on the proof of income row, the stated figure, the declared figure, the difference and a chip in words (Matches, Income mismatch, Could not be read, OCR unavailable) with the "Simulated" label, a "Latest" marker on the newest version and, when the check is not a match, one line saying what to do next, Verify at outline weight and an upload-a-new-version control for the loan officer; the case's decision area lists RF_INCOME_MISMATCH with its staff text when raised; the referral queue names it as the trigger. Works at phone and desktop widths; screen logic in `lib/`, data through `lib/queries.ts` and `lib/resources.ts`, no new route or navigation entry. | LND-WF-006, Mechanics responsive application | CH-4 | UI test at two widths | Must |

## Scope decisions
LND-DOC-002 stays in scope and is labelled **Partial** in ROADMAP.md and named in docs/deferrals.md, with one cut, following the S5a ruling on partial requirements: extraction is built for the proof of income (payslip), the document F3 and the brief name; extraction from IDs and bank statements is cut as a whole. The LND-DEC-006 clause "declared vs verified income mismatch" is built; LND-DEC-006's other clauses stay as they were. Assumptions A-S5B-1 (10% tolerance, a code constant, not configuration), A-S5B-2 (a mismatch moves only an Auto-approved case; later states keep their status and show the flag) and A-S5B-3 (a check never clears or reverses a referral) are recorded in docs/assumptions.md by this change.

## Deferred requirements (whole, named in docs/deferrals.md)
- Extraction from valid IDs and bank statements (rest of LND-DOC-002), bank statement analysis (LND-DOC-007), OCR in file intake (LND-INT-010).
- F3's branch-assisted application, loan calculator and the officer confirming a verified figure (step 1 and the confirm part of step 3): needs the assisted-application flow (S5 rest).
- A configurable tolerance and referral-trigger configuration (LND-DEC-006 "configurable", LND-PC-005/006): needs the configuration editor.
- Seeded F3 persona (Liza Navarro): the personas are covered by unchanged F1/F2/F6 suites; the demo uses an uploaded synthetic payslip with the marker line.

## What this changes in earlier criteria (MODIFIED, named in the change's design)
- AC-S5A-04 and AC-S5A-18 said "no OCR runs and no value is extracted": it now holds for the stored version record and for every type except proof of income; the extraction lives in its own check record.
- AC-S5A-20 said documents never change the status: it now holds except for the AC-S5B-04 move of an Auto-approved case to Referred on an income mismatch.
- The S3 simulator switch lists gain `ocr`.

## How this connects to F1, F2 and F6
F1 (Maria, Auto-approved), F2 (Joel, Referred) and F6 (Ramon, sanctions decline) run without a payslip upload, so no check exists and their cases behave exactly as before: the decision record is never written by this slice, the replay is unchanged, and the extra trigger appears only when a check raised it. Maria is the natural demo for the F3 move: upload a payslip stating 120,000.00 to her Auto-approved case and she becomes Referred with RF_INCOME_MISMATCH, then follows the S2 flow.
