# Screens: list pagination (S14a)

Shaped against `PRODUCT.md`, `DESIGN.md` (Layout, Buttons, Inputs) and the "Frontend conventions" of `AGENTS.md`. No screen is new; the nine list screens gain one pager each, and the booking queue gains one per group.

## The pager (`packages/ui` `Pagination`)

One quiet row under the list, inside the same content column and right edge as the list above it. It decorates nothing: no card, no shadow, mist text for the count, ledger ink buttons.

```
Showing 26 to 50 of 130                                  Rows per page [25 v]
[ Previous ]   Page 2 of 6   [ Next ]
```

- Desktop (sm and up): one line, count at the left, then "Rows per page" and its `Select` at the right; the Previous / "Page n of m" / Next group is centred between them or wraps onto a second line when the column is narrow. The count line and the controls share the list's width.
- Phone (375 px): three stacked blocks, count first, the buttons in one row with Previous and Next each at least 44 px wide and tall (they share the row, "Page n of m" between them), the select last at full width. No horizontal scroll.
- Buttons: the shared outline `Button`, `h-11`, disabled at the first and last page (visible disabled state, `not-allowed`); hover and the one gold focus ring come from the shared classes. No icons needed; the words are the target.
- The count line is a polite `role="status"` region ("Showing 26 to 50 of 130"); the page position is also in the live region text so a screen reader hears it on change. The wrapper is `nav` named "<List> pages".
- One page: only the count line ("Showing 1 to 7 of 7"), no buttons and no select. No rows: nothing (the screen's own empty state stays).
- A moving page keeps the old rows on screen (`keepPreviousData`) and sets `aria-busy` on the list, so the list never blanks between pages.
- After a page change, focus stays on the button that was pressed (a disabled Next at the last page hands focus to Previous); the list does not scroll the page away.

## Screens

| Screen | Route | Pager label | Notes |
|---|---|---|---|
| Applications | `/applications` | "Applications pages" | the "n applications" line becomes the count line of the pager; the empty state stays |
| Booking queue | `/booking` | "Ready to prepare pages", "Waiting for approval pages", "Booked pages" | each group keeps its heading and count chip (the chip shows the group total); the pager sits under the group's list; a group with 25 rows or fewer shows only its count line, so the three sections do not look like three tables of controls |
| Referral queue | `/referral` | "Referral queue pages" | oldest referred first, unchanged |
| Approval queue | `/approvals` | "Approval queue pages" | newest updated first, unchanged |
| Booking failed | `/booking-failed` | "Booking failed pages" | reconciliation section below is unpaged and unchanged |
| Compliance queue | `/compliance` | "Compliance queue pages" | |
| Consent records | `/compliance` (below the queue) | "Consent records pages" | named paging (`consent`); the existing heading line ("Showing n of total") becomes the pager's count line; filters and Clear filters reset to page 1 |
| Collections queue | `/collections` | "Collections queue pages" | a bucket tile or clear resets to page 1; the simulated label stays |
| Rule-set change log | `/rulesets` (the Change log disclosure) | "Change log pages" | newest first; the pager sits inside the disclosure |
| Booked loans (Should) | `/demo` | "Booked loans pages" | simulated label stays |

## States

- 0 rows: the screen's empty state, no pager. 1 row: count line "Showing 1 to 1 of 1". 25 rows exactly: count line only. 26 or more: the full pager.
- Loading the first page: the screen's `Loading`. Loading the next page: previous rows stay, list `aria-busy`.
- Error on a page: the screen's `Alert` with retry, the pager stays (so the user can go back).
- The page no longer exists after the data shrinks: the hook moves to the last page; no error shown.
- Roles and API errors are unchanged; a 403 is still the readable message.

## Layout check

Every route above at 375, 768, 1280, 1920 and 2560 px with 0, 1, 25 and more than 25 rows. The pager's right edge is the list's right edge; every control is 44 px; the cursor is a pointer on Previous, Next and the select. `docs/ui-checks/layout-check.md` runs before the screens are edited (older failures first) and again after.
