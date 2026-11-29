## ADDED Requirements

### Requirement: The collections performance report gives contact, promise, cure and recovery figures
The supervisor SHALL be able to read `GET /reports/collections-performance`, covering the collection cases created in an optional date range (UTC days, as the other reports; no range means all cases), whatever their source. It SHALL give, by bucket and in total: the contact rate (contacts that reached the borrower, that is with outcome reached, promise to pay or refused to pay, over all contacts logged), the promise-kept rate (Kept over Kept plus Broken, Open promises counted apart), the cure rate (cured cases over cases) and recovery (the overdue amount of cured cases against the overdue amount of all cases, and their ratio), with the counts and amounts behind each rate. Counts SHALL be integers, money exact decimal strings, rates decimal strings of 4 digits, and a rate whose denominator is 0 SHALL be `null`, never 0. Totals SHALL equal the sum of the bucket rows. The body SHALL say `simulated: true` and SHALL carry no account number, borrower name, note, collector name or case id. A report over fewer than 10 cases SHALL carry `lowVolume: true` (LND-RPT-005, LND-IH-007).

#### Scenario: AC-RPT5-01 the contact rate counts contacts that reached the borrower
- **GIVEN** four contacts logged on the cases, three with outcome reached, promise to pay or refused to pay and one with no answer
- **WHEN** the supervisor reads the report
- **THEN** contacts is 4, reached is 3 and the contact rate is "0.7500"

#### Scenario: AC-RPT5-02 the promise-kept rate leaves open promises out
- **GIVEN** one Kept, one Broken and one Open promise
- **WHEN** the supervisor reads the report
- **THEN** promises is 3, kept 1, broken 1, open 1 and the promise-kept rate is "0.5000"

#### Scenario: AC-RPT5-03 the cure rate is cured cases over cases
- **GIVEN** four cases of which one is Cured
- **WHEN** the supervisor reads the report
- **THEN** cases is 4, cured is 1 and the cure rate is "0.2500"

#### Scenario: AC-RPT5-04 recovery is summed exactly
- **GIVEN** cured cases with overdue amounts 3250.00 and 8400.50 and one open case with 21300.00
- **WHEN** the supervisor reads the report
- **THEN** recovered is "11650.50", overdue is "32950.50" and no amount is a float

#### Scenario: AC-RPT5-05 rows by bucket add up to the totals
- **GIVEN** cases in the buckets 1-30, 31-60 and 90+
- **WHEN** the supervisor reads the report
- **THEN** three bucket rows are listed, a bucket with no case is not, and every total equals the sum of its column

#### Scenario: AC-RPT5-06 the range selects cases by creation day and a bad range is refused
- **GIVEN** one case created on 2026-11-10 and one on 2026-11-20
- **WHEN** the supervisor reads the report with from 2026-11-15, and then with `to` before `from`, and then with `from=yesterday`
- **THEN** the first counts one case and each bad range answers 400 with a readable problem, changing nothing

#### Scenario: AC-RPT5-07 no case gives zeros and null rates
- **GIVEN** no collection case in the range
- **WHEN** the supervisor reads the report
- **THEN** the answer is 200 with every count 0, every amount "0.00" and every rate null

#### Scenario: AC-RPT5-07 a rate with no denominator is null while the others show
- **GIVEN** cases with no contact and no resolved promise
- **WHEN** the supervisor reads the report
- **THEN** the contact rate and the promise-kept rate are null and the cure rate is a number

#### Scenario: AC-RPT5-08 few cases are flagged
- **GIVEN** 9 cases, and then 10 cases
- **WHEN** the supervisor reads the report each time
- **THEN** lowVolume is true for 9 and false for 10, and no figure is padded

#### Scenario: AC-RPT5-09 the report is simulated and has no personal data
- **WHEN** the supervisor reads the report over the seeded Teresa Villanueva case after a feed load and a contact with a note
- **THEN** the body has `simulated: true` and contains no account number, borrower name, note, collector name or case id

### Requirement: Only the supervisor reads the collections performance report, and only by GET
The route SHALL be open to the loan ops supervisor only; any other signed-in role, the Collections role included, SHALL get 403 and an unauthenticated call 401, changing nothing. No role gains or loses an action. The route SHALL offer GET only; any other method SHALL be refused and change nothing (LND-CMP-011, ADR-003).

#### Scenario: AC-RPT5-10 other roles are refused
- **WHEN** a loan officer, an approver, loan ops, compliance, collections and the demo operator each read the report, and then an unauthenticated caller does
- **THEN** the signed-in roles get 403, the unauthenticated caller gets 401, and no data is returned

#### Scenario: AC-RPT5-11 a write method is refused
- **WHEN** the supervisor sends POST, PUT, PATCH and DELETE to the route
- **THEN** each is refused and no case, contact or promise changes

## MODIFIED Requirements

### Requirement: The supervisor has one Reports screen
The staff console SHALL give the loan ops supervisor one Reports screen with the four reports (origination funnel, turnaround, decision mix and collections performance), one date range, and for each report its own loading, empty and error states with a readable message, so one failing report never hides the others. The collections performance section SHALL show the four rates with the counts behind them, the recovery amounts, a table by bucket, the "Simulated" label and a note when the figures cover few cases. The screen SHALL work at phone and desktop widths without horizontal scrolling or hidden actions, and its navigation entry SHALL be shown to the supervisor only (the API enforces access, not the entry).

#### Scenario: AC-RPT-11 the screen shows the reports and its states
- **GIVEN** the supervisor is signed in
- **WHEN** they open Reports at a phone width and at a desktop width, with data, with an empty range and with the API failing
- **THEN** the four reports, the empty message and a readable error message are shown, with no horizontal scrolling

#### Scenario: AC-RPT-11 the entry is for the supervisor
- **WHEN** a loan officer and the supervisor each look at the navigation
- **THEN** only the supervisor sees the Reports entry

#### Scenario: AC-RPT5-12 the collections section shows its figures and says simulated
- **GIVEN** the supervisor opens Reports over four simulated cases
- **WHEN** the collections performance section loads
- **THEN** it shows the rates with their counts, the recovery amounts, the bucket table, "Simulated" and a note that the rates cover few cases; with no case it shows the empty message, and if only that report fails it shows an error with a retry while the other three still show
