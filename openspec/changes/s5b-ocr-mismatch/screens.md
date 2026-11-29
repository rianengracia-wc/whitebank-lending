# Screen brief: s5b-ocr-mismatch

Status: drafted by the main session from the s5a panel brief and the acceptance file; to be confirmed by the product owner at the UI gate.
Mode: Operate (staff console), web only, 375 px to 2560 px. Visual authority: `DESIGN.md` (Ledger Desk) and `PRODUCT.md`; behaviour: the specs in this change and `docs/acceptance/s5b-ocr-mismatch.md`. Three small additions to existing screens: no new route, no new navigation entry, no new proxy allow-list entry.

## 1. Income check block (Documents panel, proof of income row)

- **Job and role:** let the officer see at once whether a payslip agrees with the income the applicant declared. Shown to every role that may read documents; one new control for the loan officer on a flagged row (Upload a new version); verify and reject stay as they are.
- **Where:** inside the proof of income version it reads (and so on every version that has a check), under the file line, above the review line. The latest version's block carries a "Latest" marker (the same word and chip as the Versions list); older ones are quieter. The Versions list shows the check only for earlier versions, never twice for the latest.
- **Elements, in order:** a chip in words with tone and dot (Matches, Income mismatch, Could not be read, OCR unavailable); then, when there are figures, a small definition list: "Stated on the payslip", "Declared by the applicant", "Difference" (signed, for example +PHP 30,000.00); then the "Simulated" label beside the stated figure, as a quiet text label like the scan label. One help line under every check that is not a match: Income mismatch: "The stated income differs from the declared income by more than 10%. Check the document before you verify it." Could not be read: "No monthly income line was found. Check the document by eye." OCR unavailable: "The simulated OCR did not answer. The file is stored; upload a new version to try again." On such a row Verify has outline weight (no loud primary action under a flag) and the loan officer gets an "Upload a new version" control.
- **States:** a version with no check shows nothing (non-proof types, and a version whose hook has not run). No loading state of its own: it arrives with the documents view.
- **Phone (375 px):** the definition list stacks label over value; the chip wraps under the file line; no horizontal scroll. Wide: two-column definition list inside the existing row card.
- **Accessibility:** the chip text is the status (never colour alone); the block is a `dl`; the "Latest" and "Simulated" labels are text; a mismatch chip is not announced in a live region (it is not a user action).
- **AC ids:** AC-S5B-14, 17.

## 2. Raised trigger in the case view (decision area)

- **Job:** a case referred by a payslip mismatch explains itself without opening the Documents panel.
- **Elements:** the line under the header that names the primary trigger shows "Income does not match the payslip" when the decision named none; in the decision area, after the decision's own reason codes, one more row for RF_INCOME_MISMATCH with its staff text and a small label "Raised from a document check (simulated)". The decision's own codes, score and rule results are unchanged and never merged with it.
- **AC ids:** AC-S5B-04, 05, 17.

## 3. Referral queue

- **Job:** the officer sees the trigger in words.
- **Elements:** the existing trigger cell shows "Income does not match the payslip" for RF_INCOME_MISMATCH (label from `lib/referral-model.ts`); time since referral counts from the history entry that referred the case.
- **AC ids:** AC-S5B-04, 17.

## History panel (existing)

The four `income_check_*` entries arrive as sentences (`lib/history-model.ts`) with the Simulated label and the system as actor; a mismatch that referred the case reads as its status change.
