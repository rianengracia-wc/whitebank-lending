# Screen brief: s8a-collections-core

Status: confirmed by the product owner.
Mode: Operate (staff console), web only, 375 px to 2560 px. Visual authority: `DESIGN.md` and `PRODUCT.md`; behaviour: `specs/collections/spec.md` and `docs/acceptance/s8a-collections-core.md` (AC-S8A-22 for the screens). The earlier briefs (archived `screens.md` of S2, S3, S10a) are the pattern: one `h1`, a card per section, the shared `Select`, `Button` and `inputClass`, one content column.
Note: the screens were first built before this brief existed (outside the flow); this brief is what they are checked against, and the critique may change them.

Persona: Jun Ramos, Collections. Works the queue from the most overdue loan down, one contact at a time, on a desktop most of the day and on a phone when out on a visit. Everything is simulated data and says so.

## 1. Collections (Collections role only)

- **Job and role:** see where the delinquent loans stand by bucket and pick the next case to work. Route `/collections`, the Collections role's home, nav entry "Collections" for that role only (cosmetic; the API enforces). Calls `GET /collections/overview`, `GET /collections/queue` (with `?bucket=`), `POST /collections/feed/load`.
- **Elements, in order:**
  1. Page header: title "Collections", a "Simulated" label and the primary button "Load the daily feed" at the right edge of the content column.
  2. One line under the header: "Simulated: the feed, the loans and every figure here are simulated."
  3. After a load, one status line in words: "Feed loaded: 4 opened, 0 refreshed, 0 cured." A refused load (feed unavailable) shows the API text as an alert and keeps everything else.
  4. **Bucket tiles:** four tiles (1-30, 31-60, 61-90, 90+ days past due), each with the number of open cases and the overdue total in the tenant money format. A tile is a toggle that filters the queue; the active tile has a visible pressed state, a second press clears the filter. Two columns on a phone, four from `lg`.
  5. **Collector queue** heading with the case count ("4 open cases") and the filter in words ("Collector queue, 31-60 days"). Each row is one link to the case: borrower name and account number, days past due and bucket, overdue amount "of" the outstanding balance, and the open promise ("Promise: PHP 5,000.00 by 2026-12-03") or "No promise". Most overdue first.
- **States:** loading skeleton per block; the empty queue says "No open cases. Load the daily feed to open cases for the delinquent loans."; an overview or queue error is an alert with Try again; a user of another role sees "Only the Collections team can work collection cases." and no case data.
- **Primary action:** Load the daily feed (a safe, repeatable action; no confirmation step, it changes only simulated data and is idempotent).
- **Accessibility:** one `h1`, the queue heading an `h2`, tiles are buttons with `aria-pressed`, each row is one link with a full name (borrower, days, overdue), targets at least 44 px, no colour-only meaning.
- **Phone:** tiles in two columns, rows wrap to stacked lines inside one link, the load button stays reachable at the header, no horizontal scroll at 375 px.
- **Not on this screen:** assignment of cases to collectors, team or performance views, exports, reminders.
- **AC ids:** AC-S8A-22 (UX), AC-S8A-01 to 03, 06, 07 (what is shown).

## 2. Collection case (Collections role only)

- **Job and role:** work one loan: read the figures, log the contact that just happened, record a promise, see what has already been done. Route `/collections/{id}`; "Back to the queue" in the header. Calls `GET /collections/cases/{id}` and `POST /collections/cases/{id}/contacts`.
- **Layout:** one column on phone, two columns from `xl`: left the loan, the contact form and the promise; right the contact log and the case history.
- **Elements, in order:**
  1. Page header: the borrower's name as the title, "Simulated" label, "Back to the queue".
  2. **Loan** card (simulated): account, status (Open or Cured), days past due with the bucket, overdue, outstanding balance, feed date, as label and value pairs.
  3. **Log a contact** card (open case only): Channel (shared `Select`: Call, SMS, Email, Field visit), Outcome (shared `Select`: No answer, Wrong number, Reached, Promise to pay, Refused to pay), and only for "Promise to pay" the promised amount (decimal text, "5000.00") and the promised date (date input); a Note (up to 1,000 characters). Two columns from `sm`, the note and the button full width. Primary button "Log contact". Mistakes in the form show beside the field before any call; a refusal by the API (the contact rules, a second open promise, a promise above the balance or outside the dates) shows as an alert above the button in the API's own words, with the form kept as typed. Success says "Contact logged." and clears the form.
  4. A cured case replaces the form with one line: "This case is cured: the loan left the feed, so no contact or promise can be added."
  5. **Promise to pay** card: the promise (amount, date, status Open, Kept or Broken) or "No promise yet."
  6. **Contact log** card (simulated): channel and outcome, collector and time, the note; "No contacts yet." when empty.
  7. **Case history** card (simulated): one line per entry in plain words ("Case opened from the feed", "Contact logged", "Promise to pay recorded", "Promise broken: the date passed and the loan is still overdue", "Case cured: the loan left the feed"), actor and time.
- **States:** loading skeleton; not found or a failed read is an alert with Try again; another role sees the not-allowed message and no case data.
- **Primary action:** Log contact. Not a consequential action in the booking sense (nothing is booked or approved), so no confirmation step; the contact rules are the guard and their refusal is shown in words.
- **Accessibility:** one `h1`, an `h2` per card, every field has a label and its error is tied to it (`aria-describedby`), the date input is a native date input, focus stays on the form after a refusal, targets at least 44 px, the refusal is announced (`role="alert"`).
- **Phone:** one column in the order above; the form fields stack; the log and history follow the form.
- **Not on this screen:** editing or deleting a contact (the log is append-only), restructuring, write-off, reminders, notes shown outside the contact log.
- **AC ids:** AC-S8A-22 (UX), AC-S8A-08, 09, 11, 12, 14, 15, 16, 17, 25, 26 (what is shown and refused).

## Open decisions for the product owner
1. Keep "Load the daily feed" as a visible button for the demo, even though a daily trigger exists (it lets a reviewer open cases without waiting). Recommended: keep.
2. No confirmation step before logging a contact. Recommended: none, the contact rules and the append-only log are the guard.
3. The case page for a Cured loan stays readable, with no form. Recommended: keep.
