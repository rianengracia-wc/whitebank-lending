# Screen briefs: s3-hardening

Status: confirmed by the product owner (task 7.0).
Mode: Operate (staff console), web only, 375 px to 2560 px. Visual authority: `DESIGN.md` (Ledger Desk) and `PRODUCT.md`; behaviour: the specs in this change and `docs/acceptance/s3-hardening.md`; the S2 briefs (archived `screens.md`) are the pattern: queue rows as cards on a phone and a list above, a case with two columns from `xl`, confirmations that repeat who and how much.
Decided so far: no new screen for the demo operator (the switches are used through the API; it lands on a one-line page); Compliance gets one queue and the read-only case; loan ops gets one queue and a retry panel on the existing case page.

## Rules for all four screens

The S2 rules apply unchanged: content in the shell column, one large figure (the amount), a status as words plus tone plus dot, 44 px controls with hover, focus and disabled states, confirmations that repeat who, how much and what cannot be undone, loading skeletons, one-line empty states, errors with the way out and Try again, logic in pure functions in `lib/`, data in `lib/queries.ts` and `lib/resources.ts`, tests with typed fixtures and the layout check at 390 px and 1280 px (plus the five S2 widths in wave 5). Failure wording is plain: no error class names, no "timeout" without saying what it means for the loan.

## 1. Booking failed queue (loan ops, supervisor)

- **Job and role:** see which approved bookings the core did not confirm and open one to retry. Route `/booking-failed`, nav entry "Booking failed" (loan ops and the supervisor). Calls `GET /queues/booking-failed`.
- **Elements, in order:** page header (title, count "2 bookings need attention"); rows, oldest failure first. Each row: initials, applicant and short reference, the amount (the figure) over tenor, the status chip "Booking failed", the reason in words ("The core did not answer in time"), "3 attempts, last 12 min ago", and the idempotency key reference as small muted text. The whole row opens the case. Under 640 px each row is a card: name and amount on top, reason and attempts below.
- **States:** loading skeleton; empty "No failed bookings. A booking that the core does not confirm appears here."; error with Try again.
- **Primary action:** open the case. No action in the row.
- **Accessibility:** a list of links, one per case, with applicant, amount and reason in the accessible name; page title "Booking failed".
- **AC ids:** AC-S3-23 (UX), AC-S3-33.

## 2. Failed booking panel and Retry (loan ops)

- **Job and role:** retry the booking safely. A panel at the top of the existing case page when the status is Booking failed. Calls the case reads, `GET /applications/:id/loan` (404 until booked) and `POST /applications/:id/booking/retry`.
- **Elements, in order:** a banner "Booking failed: the core did not confirm this loan. Nothing was booked." with the reason, the attempts ("3 attempts, the last at 14:02") and the key reference; a note "Retrying uses the same key, so the loan cannot be booked twice, even if the core had already created it."; then the **Retry booking** button (loan ops only). The supervisor sees the banner and the facts and no button, with the line "Only loan operations can retry a booking."
- **Confirmation:** "Retry this booking?" repeating the applicant, the amount and tenor, the key reference, and "The supervisor's approval already stands. The loan is booked once."
- **Results:** success: the panel is replaced by the booked loan view (account number, schedule, disbursement, labelled simulated) and the chip reads Booked; failure again: the banner shows the new attempt count and reason and the line "The core still did not confirm. Your approval and the key are unchanged." (staff never see demo tools or switch names). A 409 (already booked or no longer failed) shows the problem detail in plain words and refreshes the case.
- **Phone:** the Retry button is in the card at the bottom, full width, at least 44 px high; the confirmation is a full-width dialog.
- **Accessibility:** the banner is `role="alert"` once; the button's accessible name includes the applicant; focus moves to the result after the dialog closes.
- **AC ids:** AC-S3-11, 12 (UX), AC-S3-21 (UI hiding, cosmetic), AC-S3-33.

## 3. Compliance queue (Compliance)

- **Job and role:** see the cases declined by the sanctions knockout and escalated to Compliance. Route `/compliance`, Diane's landing page and her only navigation entry. Calls `GET /queues/compliance`.
- **Elements, in order:** page header (title, count); rows, newest first. Each row: applicant and short reference, the amount (the figure) over tenor, the status chip "Declined" with the label "Escalated to Compliance", and the escalation time. The whole row opens the case. Under 640 px each row is a card.
- **States:** loading skeleton; empty "No escalated cases."; error with Try again.
- **Primary action:** open the case.
- **Accessibility:** a list of links with applicant and amount in the name; page title "Compliance queue".
- **AC ids:** AC-S3-19 (UX), AC-S3-33.

## 4. Read-only case (every role that may open it; the sanctions detail for Compliance)

- **Job and role:** see an escalated case. The existing case page with a read-only banner "This case is under Compliance review and is read-only. No action can be taken." and no action buttons for anyone. Calls the case reads and, for Compliance only, `GET /applications/:id/compliance`.
- **Compliance sees, in order:** header (applicant, status chip "Declined"), the banner, the amount as the figure, a **Sanctions detail** card (the knockout code and its staff text, the screening result, the raw simulated response in a collapsed disclosure, the escalation time, labelled simulated), then the decision and the history in full.
- **Every other role sees:** header, the banner, the amount, the **generic borrower-safe reason** only ("We are unable to approve this application based on our lending criteria."), and the history with times and actions but no notes. Nothing on the screen mentions sanctions or screening, for them, in any text, label or accessible name.
- **States:** loading skeleton; if the compliance detail fails to load, the rest of the case stays and the card shows the problem with Try again.
- **Accessibility:** the banner is a status region, not an alert (it is not new information after the first read); the raw response disclosure is a native `details`; no information is by colour alone.
- **AC ids:** AC-S3-18, 19 (UX), AC-S3-33.

## Navigation and landing (task 7.1)

Loan ops and the supervisor: "Booking queue" and "Booking failed". Compliance: "Compliance queue" only, landing `/compliance`. Demo operator: no navigation; landing on a plain page "The simulator switches are used through the API." with the sign-out control. The loan officer and the approver gain nothing new.
