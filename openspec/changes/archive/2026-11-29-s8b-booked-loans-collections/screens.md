# Screen brief: s8b-booked-loans-collections

Status: confirmed by the product owner.
Mode: Operate (staff console), web only, 375 px to 2560 px. Visual authority: `DESIGN.md` and `PRODUCT.md`; behaviour: `specs/collections/spec.md`, `specs/access-control/spec.md`, `docs/acceptance/s8b-booked-loans-collections.md` (AC-S8B-16). The pattern is the archived S8a brief (`archive/2026-11-29-s8a-collections-core/screens.md`): one `h1`, a card per section, the shared `Select`, `Button` and `inputClass`, one content column. Changed screens keep everything in that brief and add only what is below.

Personas: the demo operator (prepares the demo: picks a booked loan and marks an installment missed); Jun Ramos, Collections (sees the booked loan in the queue and works it). Everything is simulated data and says so.

## 1. Demo operator page (demo operator only) `/demo`, new content

- **Job and role:** make a loan that F1 or F2 booked go delinquent, so the next feed load puts it into Collections. Route `/demo` (already the demo operator's home). Calls `GET /dev/booked-loans` and `POST /dev/booked-loans/{accountNumber}/missed-installments` (both need a proxy allow-list entry and a `server.test.ts` case).
- **Elements, in order:**
  1. Header: title "Demo operator", a "Simulated" label; one line: "The simulator switches are still used through the API. Here you mark a booked loan's installment missed; Collections picks it up at the next feed load."
  2. **Booked loans** card: a list, one row per booked loan: borrower name, account number, tenor ("12 installments"), the missed installments in words ("Missed: 1, 2" or "None missed"), and a "Mark missed" button that selects the loan. Empty state: "No loan has been booked yet. Book one through the F1 or F2 flow first."
  3. **Mark an installment missed** card (card with the selected loan on top, shared `Select` for the installment 1 to tenor, installments already missed disabled with "(missed)"; days past due as a number field, default 1, hint "1 to 365"): primary button "Mark missed". Success: a status line "Installment 1 of SIM-1234567890 marked missed, 35 days past due, due 2026-10-26, PHP 5,208.33. Simulated. Sign in as Collections and load the feed." and the list refreshes. A refusal shows beside the field (422) or as an alert (409 "That installment is already marked missed", 403 demo mode off, 404).
- **States:** loading skeleton for the list; list error is an alert with Try again; another role sees "Only the demo operator can use this page." and no data.
- **Primary action:** Mark missed. Not irreversible in the money sense, but a mark cannot be undone in this slice, so the button text says so under it: "A mark cannot be undone." No confirmation dialog.
- **Accessibility:** one `h1`, `h2` per card, labels and `aria-describedby` on errors, targets at least 44 px, result in `role="status"`, refusals in `role="alert"`, focus moves to the first invalid field.
- **Phone:** loans stack as cards, the form follows the list, no horizontal scroll at 375 px.
- **Not on this screen:** marking an installment paid, undoing a mark, opening the application, the feed load button (that is Collections').
- **AC ids:** AC-S8B-16, 10, 11, 12, 15.

## 2. Collections queue `/collections`, changed

- Each queue row gets a source tag after the borrower name: "Booked loan" (accent) or "Simulated seed" (neutral); the overdue line is unchanged. The rest of the page is unchanged. AC ids: AC-S8B-08, 15, 16.

## 3. Collection case `/collections/{id}`, changed

- The Loan card gets a "Source" line: "Booked loan" or "Simulated seed". For a booked loan it also shows "Application" with the application id shortened and a link "Open application" to `/applications/{id}` for the roles that may open applications; for the Collections role the link is not rendered and the text says "Application reference (Collections cannot open applications)".
- A new **Missed installments** card for a booked case: one line per installment (number, due date, amount in the tenant money format) with the "Simulated" label; not shown for a seeded case.
- The history card words the new entries: "Case opened from the feed (booked loan)", "Installment 2 marked missed by the demo operator".
- **AC ids:** AC-S8B-07, 09, 15, 16.

## Open decisions for the product owner
1. Pick the installment and the days past due on the Demo page (recommended), rather than a one-click "make delinquent" button: it is what lets the reviewer choose the bucket.
2. The Collections role sees the application reference as text, not a link (it cannot open applications; AC-S8A-19 stays). Recommended: keep.
3. No confirmation dialog before a mark; the page says a mark cannot be undone. Recommended: none.

## Adjustments made while shipping
- Bucket tiles on `/collections` are one column below `sm`, two from `sm`, four from `2xl` (the S8a brief said two columns on a phone): the layout check requires every list item to be at least 240 px wide, and two tiles on a 375 px phone are 158 px.
- The signed-in user's name, role and Sign out moved from the top-right of the header to the bottom of the sidebar (and the bottom of the phone menu). The top header is now phone-only (menu button and product name).
- The demo form is capped at `max-w-2xl` so its fields do not stretch across a wide monitor.
- The case page says when an installment was marked after the last feed load ("counts in these figures after the next load"); the row button on the Demo page is "Choose loan"; form errors are announced (`role="alert"`) and cleared when the field is fixed; the Booked loan tag is a filled tag and the queue row's accessible name ends with the source; the Application line shows only the short reference.
- Left as is: the demo operator has no navigation (AC-S3-33), and the keyboard focus ring colour (a global design token, 2.83:1 on white) is a design-system decision.
