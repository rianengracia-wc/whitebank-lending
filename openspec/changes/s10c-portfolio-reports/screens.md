# Screens: Collections performance section (AC-RPT5-12)

One new section on the existing Reports screen (`/reports`), after the decision mix, under the same From and To dates. No new page, no new navigation entry. Staff console, loan ops supervisor only (the API enforces it; the entry already shows for the supervisor only).

## Section content
- Header: "Collections performance" with a "Simulated" tag. Period text as the other sections ("Showing all time").
- Note when `lowVolume`: "Based on N cases: rates are indicative only." Shown above the figures in a tinted info block. Text in the section is at 80 percent ink or darker (4.5:1 or better), after the critique.
- Four figures, each a label, the rate as a percent and the counts behind it:
  - Contact rate: "75%" and "3 of 4 contacts reached the borrower".
  - Promise-kept rate: "50%" and "1 kept, 1 broken, 1 open".
  - Cure rate: "25%" and "1 of 4 cases cured".
  - Overdue cleared (the recovery figure, relabelled after the critique so it is not read as cash): "35%" and "PHP 11,650.50 of PHP 32,950.50 overdue cleared" (amounts as the API's decimal strings, formatted with the existing money helper).
- A null rate reads "No data yet" in muted text with its counts, never 0%.
- Table by bucket (1-30, 31-60, 61-90, 90+, only buckets with cases) with columns Cases, Cured, Contacts, Reached, Promises kept, Promises broken, Overdue, Recovered; a totals row. Phone width: the table scrolls inside its own container like the other three tables, the page does not scroll sideways.
- Footnote: "Cure and recovery mean the loan left the daily feed. The feed has no payments, so recovery is the overdue amount that cleared, not cash received."

## States
- Loading: the shared loading skeleton labelled "Loading collections performance".
- Empty (no case in the range): "No data for this range." (the existing empty text), no table.
- Error: the shared alert with the readable message and a Retry; the other three sections still show.

## Widths and access
Phone (375) and desktop (1280 and up) with no horizontal page scroll; checked at 375, 768, 1280, 1920 and 2560. Another role reaching `/reports` gets the existing not-allowed state of the screen (unchanged).
