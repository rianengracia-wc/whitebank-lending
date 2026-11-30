# Screens: Reconciliation section (AC-S6C-16)

One new section on the existing Booking failed screen (`/booking-failed`), below the queue list. No new page, no new navigation entry, no control that changes data. Loan ops and the supervisor open the screen already; another role does not reach it (unchanged).

## Section content
- Heading "Reconciliation" with a "Simulated" tag, then the basis sentence from the API ("Simulated check of our own stored records ... not a comparison with the core"). All text in the section is at 80 percent ink or darker.
- Counts line, one sentence: "5 checked, 4 consistent, 1 with differences".
- Differences: when there are none, "No differences found" (also with zero counts when there is no booking case) and no list is drawn. Otherwise a list, one row per case: case reference and status badge, then one line per finding in words, "The disbursement does not match the booking: expected PHP 150,000.00, found PHP 149,999.99." The whole row is a link to `/applications/<id>?from=booking-failed` with an accessible name ("Case ab12cd34, 2 differences"). Money values arrive as decimal strings and go through the shared formatter; no arithmetic.
- Booking failed summary, shown only when the report has rows: "3 cases had a failed booking: 1 booked after retry, 2 still failed", then one row per case with attempts, last failure reason and the outcome label ("Booked after retry", "Still failed", or "Now <status>" for any other state). Rows link to the case too.

## States
- Loading: the shared skeleton labelled "Loading reconciliation".
- Error: the shared alert with the readable message and Try again; the queue above is unaffected, and a failing queue does not hide this section.
- Empty: as above.

## Layout
Same column as the queue (the shell gives the width). Heading and queue share one right edge. Phone: findings wrap under the case reference, rows are at least 44 px tall, no horizontal scroll at 375, 768, 1280, 1920 and 2560. Hover background, pointer cursor and the amber focus ring on the row links.

## Changes after the critique (UI gate)
- Header: "Reconciliation" alone in the h2, the Simulated tag beside it, and an "As of" time from `generatedAt`.
- Counts: three labelled figures (Checked, Consistent, With differences), the last in the problem tone only above zero.
- Rows (differences and failed bookings): applicant name first, then the ref and the status or outcome badge; the outcome is a badge (Still failed in the danger tone, Booked after retry in the success tone).
- Each finding has a red left marker; the link name is its visible text (no aria-label).
- A top border and a larger gap separate the section from the queue.
