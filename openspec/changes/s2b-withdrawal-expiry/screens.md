# Screen brief: s2b-withdrawal-expiry

Status: confirmed by the product owner (task 4.0).
Mode: Operate (staff console), web only, 375 px to 2560 px. Visual authority: `DESIGN.md` (Ledger Desk) and `PRODUCT.md`; behaviour: `specs/case-closure/spec.md`, `specs/staff-workspace/spec.md` and `docs/acceptance/s2b-withdrawal-expiry.md`. No new route and no new top-level screen: everything is added to the existing case view `/applications/[id]`. The S2 and S3 briefs (archived `screens.md`) are the pattern.

## 1. Closing a case (case view, loan officer only)

- **Job and role:** a loan officer stops an open case because the borrower asked to (Withdraw) or the bank decided to (Cancel case), and says why. Calls `POST /applications/{id}/withdraw` and `/cancel` through the BFF proxy (both need an allow-list entry). The buttons are cosmetic; the API enforces role and status.
- **Where:** a quiet row of two outline buttons, Withdraw case and Cancel case, after the primary action and after the review panels (recommendation form, approval review), so the primary action ("Mark offer accepted", "Prepare booking", and so on) stays the loudest thing on the page. Shown only to a loan officer, on Auto-approved, Referred, Recommended, Approved, Escalated, Offer accepted and Pending booking approval cases that are not under Compliance review.
- **Confirmation dialog (existing `ConfirmDialog`, with a `cancelLabel` of Keep case open so it never reads as Cancel case):** the applicant and amount summary the other dialogs show, title "Withdraw this case?" or "Cancel this case?", one sentence on what it does ("The case closes and cannot be reopened; a new application is needed"), a labelled "Reason" textarea (up to 500 characters, with an n of 500 counter, focused when the dialog opens), and the buttons Cancel and Withdraw or Cancel case. A blank reason keeps the dialog open and shows "Write the reason" under the field; nothing is sent.
- **States:** pending disables the confirm button; the dialog stays open until the request settles. An API refusal (409 closed by someone else, 422, network) shows as the red alert inside the dialog with the API detail, the typed reason is kept, and the case refreshes to its true status; the message survives the refresh.
- **Accessibility:** the textarea has a visible label and an error tied to it; focus moves into the dialog and returns to the trigger; no colour-only meaning; targets at least 44 px.
- **Phone:** the two buttons wrap onto two lines; the dialog is full width minus the gutter; no horizontal scrolling at 375 px.

## 2. A closed or expired case (case view, every role that can open it)

- **Job:** say at once that the case is finished and why.
- **Elements, in order:** the status badge in the header shows Withdrawn, Cancelled or Expired (neutral tone for all three); two lines under the header: "Withdrawn by Paolo Tan on Nov 29, 2026, 9:16 AM." and "Reason: Borrower found another lender", which takes focus once after a successful close, or "The offer expired on Dec 6, 2026, 9:16 AM without being accepted."; no action buttons for anyone.
- **History panel:** the closure appears as "Withdrew the case: <reason>" or "Cancelled the case: <reason>", and the expiry as "The offer expired without being accepted" with System as actor.

## 3. Offer expiry (offer card)

- **Job:** show how long the borrower can still accept.
- **Element:** while the case is Auto-approved or Approved, one line under the terms: "Open for acceptance until Dec 6, 2026, 9:16 AM", in the tenant date format; if that time has passed but the case has not been refreshed yet it reads "The offer period ended on ... It can no longer be accepted." Nothing on an accepted offer or on a case with no offer or no expiry (older cases).

## Not on these screens

Reopening a closed case, a reason code list, bulk close, a queue of expiring offers, a countdown, reminders (see the deferrals).

## AC ids

AC-S2B-20 (actions follow role and status, reason asked), AC-S2B-21 (labels, reason, who and when, expiry, history entries), AC-S2B-22 (phone and desktop widths).
