# Screen brief: s5a-case-documents

Status: confirmed by the product owner (task 5.0).
Mode: Operate (staff console), web only, 375 px to 2560 px. Visual authority: `DESIGN.md` (Ledger Desk) and `PRODUCT.md`; behaviour: the specs in this change and `docs/acceptance/s5a-case-documents.md`. One new element, no new route and no new navigation entry.

## Documents panel (on the existing case page)

- **Job and role:** see what a case still needs, receive a file, and check it. Shown to the loan officer, approver, loan ops and supervisor (whoever may open the case); only the loan officer sees the upload control and the verify and reject actions. Compliance and the demo operator never see it. A `Section` titled "Documents" on the case page, below the offer and above the history. It is a disclosure: closed by default and it fetches only when opened (`GET /applications/:id/documents`).
- **Elements, in order:**
  1. Summary line: "1 of 3 verified" and the checklist version in small muted text ("Checklist v1").
  2. Required documents, one row each: the document name, a status chip as words plus tone plus dot (Missing, Received, Verified, Rejected), the latest version's file name, size, uploader and time, the retain-until date, and a "Simulated" scan label. A Rejected row shows the reason under the chip and the reviewer's name. Each row opens to list every version (oldest first, newest marked "Latest"), each with its review line and a **Download** button.
  3. **Additional documents** (type other, and types the case does not require), same row layout, not counted in the summary.
  4. Upload card (loan officer only): a shared `Select` for the document type, a file input labelled "Choose file" with the hint "PDF, JPG or PNG, up to 5 MB", and the **Upload** button. A short line says "A virus scan (simulated) runs before the file is saved."
  5. On every row with a file: **Download** for its latest version; on the latest version of a Received row (loan officer only) **Verify** and **Reject**; on a Missing or Rejected row (loan officer only) **Upload** or **Upload a new version**, which sets the type and moves focus to the file field. The type defaults to the first document still outstanding. Each row leads with the file, then the review outcome, then who and when, then one quiet line with the simulated scan and the keep-until date. Reject opens a dialog (see below).
- **Dialog (Reject):** "Reject this document?" with a Mist summary block repeating the applicant, the document name and the version, a required reason field (at least 10 characters, with the counter), Cancel and **Reject document**. Verify needs no dialog: it is one tap, records the decision on that version, and shows a visible confirmation line; a mistaken decision is corrected by the opposite action on the same version (the latest review wins and every review stays in the history) or by a new upload, which resets the row to Received. While the data is cached, the disclosure label carries "x of y verified" (the fetch stays lazy, so a never-opened panel shows only "Checklist and files"). The confirming button is disabled while the request runs.
- **States:** loading skeleton rows; empty checklist "No documents are required for this case."; error with Try again; while uploading the button reads "Uploading…" and is disabled; a refused upload (wrong format, too large, infected, scan unavailable) shows the API's readable message above the card and the list is unchanged; a download failure shows its message on the row.
- **Primary action:** Upload (loan officer); Download for everyone else.
- **Phone (375 px):** rows are cards, versions stack, Verify, Reject, Upload and Download are full-width 44 px buttons in the card; the dialog is full width. No horizontal scroll.
- **Wide (from xl):** the case's two-column layout is unchanged; the panel sits in the left column (about 425 px at 1280 px), so the upload card stacks below the required rows at every width (a side-by-side layout squeezed the rows to about 87 px; found by the critique, fixed).
- **Accessibility:** native `details`/`summary` or a button with `aria-expanded` for the panel and each row; the file input has a visible label; status changes are announced in a polite live region ("Valid ID is now Verified"); every button's accessible name includes the document and version; status is never colour alone; dialogs trap and restore focus.
- **Labels:** the scan result always carries the "Simulated" label. Nothing shows a file name inside a toast or a log line.
- **Routes called (each has its proxy allow-list entry from wave 1):** `GET /applications/:id/documents`, `POST /applications/:id/documents`, `GET /applications/:id/documents/:versionId/content`, `POST /applications/:id/documents/:versionId/review`.
- **AC ids:** AC-S5A-22, 25 (UX), 17, 18 (labels).

## History panel (existing)

Document actions arrive as history entries with the status unchanged. The existing history panel shows them as plain sentences ("Paolo Tan uploaded valid ID, version 2", "Paolo Tan rejected proof of income, version 1: <reason>", "A valid ID upload was refused by the virus scan" with the Simulated label); no new component, only the sentence mapping in `lib/history-model.ts`.
