## Why

S5a lets staff store, version and review documents, but nothing reads them: an officer must eyeball every payslip against the declared income, and a misstated income never reaches the referral flow. LND-DOC-002 (OCR with values flagged for mismatch) and the "declared vs verified income mismatch" trigger of LND-DEC-006 close that gap (flow F3, steps 2 and 3). S5a left an attachment point for it (`DocumentStoredHooks`, S5a design decision 13). Acceptance criteria: `docs/acceptance/s5b-ocr-mismatch.md` (AC-S5B-01 to 17). Ticket keys do not exist in this project; the slice id is `s5b-ocr-mismatch`.

## What Changes

- A SIMULATED OCR port (`OcrPort`, `packages/contracts`) with a deterministic adapter that reads the line `MONTHLY-INCOME: <amount>` from an uploaded proof of income, a new `ocr` dev switch (outage, timeout, malformed) and the same bounded retry as the virus scan.
- A handler registered on `DocumentStoredHooks` runs the OCR after a proof of income version is stored, compares the stated income with the declared income (more than 10%, decimal arithmetic) and stores one append-only income check per version (matches, mismatch, not read, unavailable).
- A mismatch raises the referral trigger RF_INCOME_MISMATCH on the S2 referral flow: an Auto-approved case becomes Referred (one history entry), a Referred case keeps its status and gains the trigger after the ones the decision named, a case further along only shows the flag. The decision record is never written.
- The upload answer and the four S5a routes keep their shape; the income check is read through the existing documents view, and the trigger through the existing decision and referral-queue reads. No new route, so no proxy allow-list entry.
- Backoffice: an income check block on the proof of income row of the Documents panel (stated, declared, difference, a chip in words, a "Simulated" label), the raised trigger in the case view's decision area, and its label in the referral queue.
- Case history gets `income_check_*` entries; docs: ROADMAP, STATUS, deferrals, assumptions, architecture.
- LND-DOC-002 is **Partial**: payslip (proof of income) extraction only; ID and bank statement extraction are cut as a whole and named in `docs/deferrals.md`. The F3 branch-assisted application and the officer confirming a verified figure are cut whole too.
- **Modified earlier behaviour (named, not silent):** S5a said no OCR runs and documents never change the status; both now have one named exception each (see Modified Capabilities).

## Capabilities

### New Capabilities
- `income-verification`: the simulated OCR port and its switch, the income check per proof of income version, the mismatch rule, the RF_INCOME_MISMATCH trigger and its effect by case status, the check's visibility, immutability and labels.

### Modified Capabilities
- `case-documents`: "The loan officer uploads a document with a type" (no longer "no OCR runs": a proof of income is read, the version record itself still holds no extracted value) and "Documents do not change the case, and nothing sensitive is logged" (status can move once, on an income mismatch of an Auto-approved case).
- `referral-routing`: "Every referral names its triggers" (RF_INCOME_MISMATCH is raised after the decision, listed after the decision's own triggers) and "Referred cases appear in the loan officer's queue only" (a case referred by a mismatch is listed with RF_INCOME_MISMATCH).
- `case-history`: "Every state change appends a history entry" (income check entries).
- `staff-workspace`: "Case view explains the case in plain words" (raised trigger), "The loan officer works referred cases from a queue" (label) and "The case view has a Documents panel" (income check block).

## Impact

- `packages/contracts` (OcrPort, result validator, `ocr` port name), `packages/core` (`ocr` switch, RF_INCOME_MISMATCH text, income check DTO, optional `raisedTriggers` on the decision DTO), `packages/base` (new `income-verification` module, simulated adapter, entity and migration `1764009000000_income_checks.ts` in range 1764009000000-1764009999999, small reads in `documents`, `decisioning` and `referral`), `apps/api` (module wiring, test utils), `apps/backoffice` (panel, case view, referral model, history sentences).
- Tests touched: the S5a acceptance suites are run unedited first; only an assertion invalidated by the new `income_check_not_read` history entry on a stored proof of income may change, and each such change is named in tasks. F1, F2, F6 and S3 suites are not edited.
- No new dependency, app or login; no change to AGENTS.md, docs/adr, openspec/config.yaml or agent files.
