# Screen brief: s10a-reports

Status: confirmed by the product owner (task 4.0).
Mode: Operate (staff console), web only, 375 px to 2560 px. Visual authority: `DESIGN.md` (Ledger Desk) and `PRODUCT.md`; behaviour: `specs/ops-reports/spec.md` and `docs/acceptance/s10a-reports.md`. The S2 and S3 briefs (archived `screens.md`) are the pattern: content in the shell column, 44 px controls with hover, focus and disabled states, loading skeletons, one-line empty states, errors with the way out and Try again.

## 1. Reports (loan ops supervisor only)

- **Job and role:** see how the pipeline performs for a period: where applications go, how fast referrals are worked, why they decline or refer. Route `/reports`, nav entry "Reports" for the supervisor only (cosmetic; the API enforces). Calls `GET /reports/funnel`, `/reports/turnaround`, `/reports/decision-mix` with the same `from` and `to`.
- **Elements, in order:**
  1. Page header: title "Reports", one line "Counts and times from the case history. Read only."
  2. **Period card** (a card with a side panel on desktop, stacked on phone): two date fields "From" and "To" (shared `Select` is not needed; native date inputs with labels), a primary "Show" button, and a quiet "All time" button. Default is all time. A bad range shows the API's readable message beside the fields and keeps the last good tables.
  3. **Origination funnel:** a table by product with the columns Submitted, Referred, Approved, Declined, Booked, and a Totals row. Under 640 px each product is a card with the five figures as a label and number pair, totals last. No chart.
  4. **Turnaround:** one row per stage (Referred to Recommended, Recommended to decision, Offer accepted to Booked) with Completed, Median and Longest as "1 h 20 min" style durations. The referral row adds one line: "8 of 10 referrals within 1 day, 2 open past target" (the SLA, informational). Each stage opens a "By user" disclosure with the same three figures per person. Under 640 px, stage rows are cards.
  5. **Decision mix:** three figures (Auto-approved, Declined, Referred) and "Overridden" as a fourth; then a list of reason codes with their staff text and count, most frequent first. The restricted decline bucket reads "Declined (restricted)".
- **States:** loading skeleton per section; one-line empty text per section ("No applications in this period."); a section error with Try again that does not hide the other sections.
- **Primary action:** Show (apply the period). No write action anywhere.
- **Accessibility:** one `h1`, an `h2` per report, real tables with captions and header cells on desktop, a list of cards on phone; the period fields have labels and the error is tied to them; the page title is "Reports". No colour-only meaning.
- **Phone:** the period card sits first, full width; the tables become cards; no horizontal scrolling at 375 px.
- **Not on this screen:** channel or team splits, charts, exports, per-application rows, portfolio or collections reports (see the cut list).
- **AC ids:** AC-RPT-11 (UX), AC-RPT-01 to 07 (what is shown).
