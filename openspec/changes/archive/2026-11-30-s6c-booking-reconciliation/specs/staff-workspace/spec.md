## ADDED Requirements

### Requirement: The Booking failed screen shows the reconciliation report
The Booking failed screen (`/booking-failed`), which loan ops and the supervisor open, SHALL show a Reconciliation section below the queue: the "Simulated" label and the sentence that it checks our own records and not the core; the number of cases checked, consistent and with differences; each case with differences as a row with its findings in plain words (what was expected and what was found) that opens the case; and the Booking failed summary with, for each case, its attempts, last failure reason and retry outcome. The section SHALL have its own loading, empty ("No differences found") and error (message and Try again) states, so a failing report never hides the queue and a failing queue never hides the report. It SHALL have no control that changes data, no new page and no new navigation entry, and SHALL work at phone and desktop widths with no horizontal page scroll. It reads through `lib/queries.ts` and `lib/resources.ts`, and the BFF allow-list has the route (LND-BKG-005).

#### Scenario: AC-S6C-16 the section shows the figures and the differences
- **GIVEN** the report has 5 cases checked, 4 consistent and one case with `DISBURSEMENT_MISMATCH`
- **WHEN** Marco opens the Booking failed screen
- **THEN** the section shows the Simulated label, "5 checked, 4 consistent, 1 with differences", the case with its finding in words and a link that opens it

#### Scenario: AC-S6C-16 the retry outcome is shown
- **GIVEN** the summary has one case booked after retry and one still failed
- **WHEN** Marco opens the screen
- **THEN** each case shows its attempts, its last failure reason and "Booked after retry" or "Still failed"

#### Scenario: AC-S6C-16 no differences and no data say so
- **GIVEN** the report has cases checked and no difference, or no booking case at all
- **WHEN** the screen loads
- **THEN** it reads "No differences found" (with zero counts when there is no booking case), and no table or list is drawn

#### Scenario: AC-S6C-16 one failing request does not hide the other
- **GIVEN** the report request fails with a readable message while the queue loads
- **WHEN** the screen shows
- **THEN** the queue is shown, the section shows the message with Try again, and the same holds in reverse when the queue fails

#### Scenario: AC-S6C-16 the supervisor sees the section too
- **WHEN** Ella opens the Booking failed screen
- **THEN** the section is shown, and a role that cannot open the screen does not reach it (unchanged)
