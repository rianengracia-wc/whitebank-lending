# collections Specification

## Purpose
Lets the Collections role work delinquent loans from a simulated daily core feed: cases by delinquency bucket, a collector queue, an append-only contact log with a promise to pay, and contact rules that enforce permitted hours and frequency on the server. Staff only; every figure is simulated.
## Requirements
### Requirement: A staff-triggered load turns the simulated daily feed into collection cases
The Collections role SHALL be able to load the simulated daily delinquency feed. Each delinquent loan becomes one collection case with its account number, borrower name, days past due, overdue amount, outstanding balance and bucket. Loading the same feed again SHALL not create a second case for a loan and SHALL refresh its figures, keeping its contact log and promise. A loan that is no longer in the feed SHALL become Cured and leave the queue and the overview, its log staying readable. Every response and screen SHALL carry the "simulated" label (LND-CLX-001, LND-IH-007).

#### Scenario: AC-S8A-01 the load creates a case per delinquent loan
- **GIVEN** the seeded feed with Teresa Villanueva at 34 days past due and no collection cases yet
- **WHEN** Jun loads the feed
- **THEN** one case per delinquent loan exists with account number, borrower name, days past due, overdue amount, outstanding balance and bucket, and Teresa's case is in the 31-60 bucket

#### Scenario: AC-S8A-04 loading twice creates no duplicate
- **GIVEN** the feed has been loaded and a contact logged on Teresa's case
- **WHEN** Jun loads the feed again with her days past due changed
- **THEN** there is still one case for her loan, its figures are refreshed and its contact log is unchanged

#### Scenario: AC-S8A-05 a loan that left the feed is Cured
- **GIVEN** a case whose loan is no longer in the feed
- **WHEN** Jun loads the feed
- **THEN** the case is Cured, it is absent from the queue and the overview, and its contact log can still be read

#### Scenario: AC-S8A-06 everything is labelled simulated
- **WHEN** Jun reads the overview, the queue and a case
- **THEN** each response and screen says the data is simulated

### Requirement: Cases are grouped into delinquency buckets
A case SHALL be in the bucket 1-30, 31-60, 61-90 or 90+ days past due, by its days past due. The overview SHALL give, per bucket, the number of open cases and the total overdue amount as an exact decimal string equal to the sum of the cases (LND-CLX-001; the bounds come from the active collections configuration, see the configuration requirement).

#### Scenario: AC-S8A-02 the bucket edges
- **WHEN** loans at 1, 30, 31, 60, 61, 90 and 91 days past due are loaded
- **THEN** they are in 1-30, 1-30, 31-60, 31-60, 61-90, 61-90 and 90+

#### Scenario: AC-S8A-03 the overview sums exactly
- **GIVEN** open cases with overdue amounts whose float sum would not be exact
- **WHEN** Jun reads the overview
- **THEN** each bucket shows its case count and its overdue total as the exact decimal sum

### Requirement: The collector queue lists open cases and opens a case
The queue SHALL list open cases, most days past due first, and SHALL be filterable by bucket; an unknown bucket SHALL be rejected. A case view SHALL show the loan figures, the contact log and the promise to pay, and an unknown case id SHALL answer 404 (LND-CLX-004, F7 step 2).

#### Scenario: AC-S8A-07 the queue is ordered and filterable
- **GIVEN** open cases in all four buckets
- **WHEN** Jun reads the queue, then the queue for bucket 31-60
- **THEN** the first list is most overdue first and the second holds only the 31-60 cases

#### Scenario: AC-S8A-07 an unknown bucket is rejected
- **WHEN** Jun reads the queue for a bucket that does not exist
- **THEN** the answer is a field-level error and nothing is returned

#### Scenario: AC-S8A-08 the case view and an unknown id
- **WHEN** Jun opens Teresa's case, then a case id that does not exist
- **THEN** the first shows her figures, contact log and promise, and the second answers 404

### Requirement: Contacts are logged in an append-only log
The collector SHALL log a contact on an open case with a channel (call, SMS, email or field visit), an outcome code from a seeded list (no answer, wrong number, reached, promise to pay, refused to pay) and a note of at most 1,000 characters. The entry SHALL store the collector, the server time and the configuration version. An unknown channel or outcome, a missing field or an over-long note SHALL be rejected with a field-level error, storing nothing. No route SHALL edit or delete an entry and the database SHALL refuse both. Notes SHALL NOT be written to logs (LND-CLX-004; AGENTS.md: never log personal data).

#### Scenario: AC-S8A-09 a contact is logged
- **GIVEN** an open case and a time inside the permitted hours
- **WHEN** Jun logs a call with the outcome "reached" and a note
- **THEN** the log shows the entry with Jun, the server time, the channel, the outcome, the note and the configuration version

#### Scenario: AC-S8A-09 invalid contacts are rejected
- **WHEN** Jun logs a contact with an unknown channel, an unknown outcome, no outcome, or a note of 1,001 characters
- **THEN** each answers a field-level error and no entry is stored

#### Scenario: AC-S8A-26 a Cured case takes no new contact or promise
- **GIVEN** a Cured case
- **WHEN** Jun logs a contact or a promise on it, and opens it by id
- **THEN** the contact or promise answers 409 with a readable message and stores nothing, and the case and its history can still be read

#### Scenario: AC-S8A-10 the log cannot be changed
- **WHEN** a client calls any edit or delete route for a log entry, and a direct database update or delete is tried
- **THEN** no such route exists and the database refuses the change

### Requirement: A promise to pay is recorded and tracked
A contact with the outcome "promise to pay" SHALL carry a promised amount and a promised date, and SHALL create a promise linked to that contact with the status Open. The amount SHALL be a decimal string above zero and not above the outstanding balance; the date SHALL be today (Manila) or later and within 30 days (assumption A-S8a-3). A case with an Open promise SHALL refuse a second promise with 409. On a feed load after the promised date an Open promise SHALL become Broken if the loan is still delinquent; on a feed load in which the loan has left the feed an Open promise SHALL become Kept (LND-CLX-004, F7 step 2).

#### Scenario: AC-S8A-11 a promise is recorded
- **GIVEN** an open case with outstanding balance PHP 48,000.00
- **WHEN** Jun logs a contact with the outcome "promise to pay", amount 5,000.00 and a date three days ahead
- **THEN** the contact is stored and the case shows an Open promise of PHP 5,000.00 linked to it

#### Scenario: AC-S8A-11 invalid promises are rejected and nothing is stored
- **WHEN** Jun logs "promise to pay" with no amount, an amount of 0.00, 5000.123, a number instead of a string, an amount above the outstanding balance, a past date, or a date 31 days ahead
- **THEN** each answers a field-level error and neither the contact nor a promise is stored

#### Scenario: AC-S8A-12 a second open promise is refused
- **GIVEN** a case with an Open promise
- **WHEN** Jun logs another "promise to pay" on it
- **THEN** the answer is 409 with a readable message and nothing is stored

#### Scenario: AC-S8A-13 a promise is marked Broken or Kept
- **GIVEN** one case with an Open promise whose date has passed and whose loan is still in the feed, and another whose loan has left the feed
- **WHEN** Jun loads the feed
- **THEN** the first promise is Broken and the second is Kept

### Requirement: Contact rules block contacts outside permitted hours and above the frequency limits
The system SHALL refuse a contact, with 422 and a plain staff message naming the rule and its limit, storing nothing, when the server clock in Asia/Manila is before 08:00 or at or after 19:00 (hours rule), or when the case already has one contact on that Manila calendar day or three in the rolling 7 days (frequency rule). The rules apply to every channel. The logged contact stores the configuration version it was checked against. The time is the server's, never the client's (LND-CLX-007, F7 step 2; values are assumption A-S8a-2 in the seeded configuration).

#### Scenario: AC-S8A-14 a call at night is refused
- **GIVEN** the Manila time is 22:30
- **WHEN** Jun logs a call on Teresa's case
- **THEN** the answer is 422 naming the permitted hours 08:00 to 19:00 and no entry is stored

#### Scenario: AC-S8A-15 the hour edges
- **WHEN** Jun logs a contact at 07:59, 08:00, 18:59 and 19:00 Manila time on different cases
- **THEN** 07:59 and 19:00 are refused and 08:00 and 18:59 are stored

#### Scenario: AC-S8A-16 the frequency limits
- **GIVEN** one contact already logged today on a case
- **WHEN** Jun logs a second one the same Manila day, and later a fourth in a rolling 7 days
- **THEN** each answers 422 naming the frequency rule and nothing is stored

#### Scenario: AC-S8A-17 the rules apply to every channel
- **GIVEN** the Manila time is 22:30
- **WHEN** Jun logs an SMS, an email and a field visit
- **THEN** each is refused with the hours message

### Requirement: The feed is also loaded daily by itself
When the daily trigger is enabled, the system SHALL load the feed once per Manila calendar day without a user; a second trigger the same day SHALL change nothing. The load records a system history entry per case change. The staff-triggered load stays available (LND-CLX-001).

#### Scenario: AC-S8A-23 the daily trigger loads once per day
- **GIVEN** the daily trigger is enabled and no load has run today
- **WHEN** the trigger fires twice on the same Manila day and once the next day
- **THEN** the feed is loaded on the first firing and the third, the second changes nothing, and system history entries exist for the cases opened

### Requirement: Buckets, contact rules and promise limits come from a versioned collections configuration
The system SHALL read bucket bounds, permitted hours, frequency limits and promise limits from the active collections configuration version (seeded as v1, no editor in this slice). Each contact SHALL store the version it was checked against and each case the version of the load that last refreshed it, and a later version SHALL apply to new loads and contacts only, never to stored contacts (LND-CLX-001, LND-CLX-007, PRD P1; values are assumptions A-S8a-1 to A-S8a-3).

#### Scenario: AC-S8A-24 stored contacts keep their configuration version
- **GIVEN** cases and contacts stored under v1 and a v2 with different bounds and hours inserted in the test
- **WHEN** a feed load and a contact run under v2
- **THEN** the refreshed case and the new contact say v2 and apply v2's values, and the earlier contact still says v1 and is unchanged

### Requirement: Every case keeps an append-only history
A case SHALL have a history that the database refuses to change, with an entry when the case is opened by a load, for each contact, when a promise is recorded, kept or broken, when the case is cured, and when a cured loan comes back in the feed and the case is reopened. For a booked loan the `opened` entry SHALL record the source `booked`, the application id and the missed installment numbers, and when an installment is marked missed while a case already exists an `installment_missed` entry (actor the demo operator, the installment number) SHALL be appended in the same transaction as the mark. Each entry SHALL carry the actor (the collector, including for a load the collector triggered, the system for the daily trigger, or the demo operator), the time and the simulated label, and the case view SHALL show them (LND-CLX-004, ES-3).

#### Scenario: AC-S8A-25 history entries for the whole path
- **GIVEN** a daily-trigger load, a contact with a promise, and a later daily-trigger load after the promised date with the loan still delinquent
- **WHEN** Jun opens the case
- **THEN** the history shows opened (system), contact (Jun), promise recorded (Jun) and promise broken (system), in order, each with its time and the simulated label, and a direct update or delete of a history row is refused

#### Scenario: AC-S8B-09 history for a booked case
- **GIVEN** a booked case opened by a load and then a second installment marked missed
- **WHEN** Jun opens the case
- **THEN** the history shows opened with source, application id and installment numbers, then installment_missed by the demo operator, each with time and the simulated label, and an update or delete of a history row is refused

### Requirement: Only the Collections role works collections, and it is narrow
The seed SHALL include the role `collections` (Jun Ramos, username `jun`). Only this role SHALL load the feed, read the overview, queue and cases, log contacts and record promises; loan officer, approver, loan ops, supervisor, Compliance and the demo operator SHALL get 403 and no token SHALL get 401, changing nothing. The Collections role SHALL answer 403 on every route not listed for it, except sign-in, `GET /auth/me` and the branding read `GET /tenant-config` that every signed-in user may call (A37). No existing role SHALL gain or lose a permission (LND-CMP-011, ADR-003 R1).

#### Scenario: AC-S8A-18 other roles are refused
- **WHEN** each other seeded role calls the feed load, the overview, the queue, a case, a contact log or a promise
- **THEN** each answers 403 and nothing changes, and a call with no token answers 401

#### Scenario: AC-S8A-18 the Collections user can sign in and read their own profile
- **WHEN** Jun signs in and calls the current-user route
- **THEN** both answer 200 with the role `collections`, and every route not listed for the role, taken from the route list, answers 403

#### Scenario: AC-S8A-19 the Collections role has no other access
- **WHEN** Jun calls the application, decision, booking, approval and compliance routes
- **THEN** each answers 403

#### Scenario: AC-S8A-19 existing roles are unchanged
- **WHEN** the permission table of the existing roles is read
- **THEN** it equals what it was before this change

### Requirement: The seed provides the collector and four simulated delinquent loans
The seed SHALL add Jun Ramos and four simulated delinquent loans, one in each bucket, including Teresa Villanueva at 34 days past due, none linked to an F1, F2 or F6 application. Running the seed twice SHALL leave one of each. No seeder is added for booked loans: they come from F1 or F2 and the demo operator's mark (LND-IH-007).

#### Scenario: AC-S8A-20 the seed is complete and idempotent
- **WHEN** the seed runs twice
- **THEN** there is one Jun and four delinquent loans, one per bucket, with Teresa at 34 days past due, all labelled simulated

#### Scenario: AC-S8B-19 no booked-loan seed
- **WHEN** the seed has run on a fresh database
- **THEN** no installment is marked missed and no booked case exists

### Requirement: Staff screens work at phone and desktop widths
The backoffice SHALL show a Collections page (bucket overview and queue) and a case page (contact form, promise to pay, the contact log) for the Collections role only, at phone and desktop widths, labelled "Simulated", with a rule refusal shown in words. The navigation lists Collections only for the Collections role; this is cosmetic and the API enforces access (LND-CLX-004, Mechanics responsive application).

#### Scenario: AC-S8A-22 the screens render at two widths
- **WHEN** the Collections page and a case page render at a phone width and a desktop width
- **THEN** the overview, queue, form and log are usable at both, "Simulated" is visible, and a refused contact shows the rule message

#### Scenario: AC-S8A-22 another role sees no collections data
- **WHEN** a loan officer opens the Collections page
- **THEN** the screen shows a clear "not allowed" message and no case data

#### Scenario: AC-S8A-22 navigation follows the role
- **WHEN** the navigation is built for each role
- **THEN** Collections appears for the Collections role only

### Requirement: A booked loan with a missed installment becomes a collection case with figures from the core
A feed load SHALL open one collection case for each loan booked through F1 or F2 that has a missed installment, keyed by account number with the seeded cases. The case SHALL show the applicant's name, days past due counted from the earliest missed due date and the load's as-of date, overdue amount equal to the exact decimal sum of the missed installments, outstanding balance equal to the simulated core's schedule balance before the earliest missed installment (the principal when that is installment 1), and the bucket. Nothing in lending code SHALL recompute a schedule. A later load SHALL age the loan and re-bucket the open case, keeping its contacts and promise; a second missed installment on the same loan SHALL refresh the same case. A booked loan with no missed installment SHALL have no case. Seeded cases, the queue, the overview and the bucket filter SHALL behave as before, with both kinds listed together. Loads SHALL stay idempotent and safe under two simultaneous loads (LND-CLX-001, PRD P2, ADR-001).

#### Scenario: AC-S8B-01 Maria's booked loan opens a case
- **GIVEN** Maria's application booked through F1 and its installment 1 marked missed 35 days ago
- **WHEN** Jun loads the feed
- **THEN** one case exists for the loan's account number with Maria's name, 35 days past due, the bucket 31-60, overdue equal to installment 1's amount and outstanding equal to the loan's principal, labelled simulated

#### Scenario: AC-S8B-02 two missed installments sum exactly
- **GIVEN** a booked loan with installments 2 and 3 marked missed
- **WHEN** Jun loads the feed
- **THEN** overdue is the exact decimal sum of the two core amounts, outstanding is the core balance after installment 1, and no figure is a float

#### Scenario: AC-S8B-03 the loan ages across a bucket edge
- **GIVEN** an open booked case at 30 days past due with a contact logged
- **WHEN** the as-of date moves a day later and Jun loads the feed
- **THEN** the same case is at 31 days past due in 31-60 with its contact log kept; the edges 60 to 61 and 90 to 91 behave the same

#### Scenario: AC-S8B-04 seeded and booked cases share the queue
- **GIVEN** the four seeded loans and one booked loan with a missed installment
- **WHEN** Jun loads the feed and reads the overview and the queue filtered by bucket
- **THEN** both kinds appear in the same queue, overview counts and bucket filter, and the seeded figures are unchanged

#### Scenario: AC-S8B-05 loading twice or at once leaves one case per booked loan
- **WHEN** Jun loads the feed twice, and then two loads run at the same moment, and a second installment is marked missed in between
- **THEN** there is still one case for the loan and its figures include the second installment

#### Scenario: AC-S8B-06 a feed failure changes nothing for booked loans
- **GIVEN** the feed switch set to outage and a booked loan with a missed installment
- **WHEN** Jun loads the feed
- **THEN** the answer is 503 `FEED_UNAVAILABLE`, no case or history entry exists for the loan, and the next load after the switch clears opens it

### Requirement: A booked case links back to its application
A case from a booked loan SHALL store and return the application id and the loan account number, its source `booked`, and the missed installments (number, due date, amount), all labelled simulated. The queue and case screens SHALL show a Booked loan tag and the application reference, as a link for the roles that may open applications. The Collections role SHALL still be unable to read applications and SHALL see the reference only. A seeded case SHALL return no application. The case SHALL be created from the stored application id, never matched by borrower name (LND-CLX-001, F7).

#### Scenario: AC-S8B-07 the case points to its application
- **GIVEN** the booked case for Maria's loan
- **WHEN** Jun reads the queue and the case
- **THEN** both give source `booked`, Maria's application id, the account number and the missed installments with `simulated: true`, and Jun reading that application answers 403

#### Scenario: AC-S8B-08 a seeded case has no application
- **WHEN** Jun reads Teresa's case
- **THEN** the source is `seed`, the application id is null and the queue labels it Simulated seed

### Requirement: The staff screens show booked loans and the demo operator can mark an installment
The Demo operator page SHALL list booked loans and offer a form to mark an installment missed (installment, days past due), showing the stored result labelled Simulated and the field errors and the 403 and 409 answers in words. The Collections page and case page SHALL show the Booked loan tag, the application reference or link and the missed installments. All SHALL work at phone and desktop widths, and a user of another role who opens the Demo operator page SHALL see a clear "not allowed" message with no data (LND-IH-007, LND-CLX-001).

#### Scenario: AC-S8B-16 the screens work
- **WHEN** the demo operator opens the Demo page, marks installment 1 of a booked loan with 35 days and then Jun opens the Collections page
- **THEN** the demo page shows the result labelled Simulated, the queue shows the booked case with the Booked loan tag, and the case page shows the application reference and the missed installment, at 375 and 1280 px

### Requirement: Notes and borrower names stay out of logs for booked loans
Loading a booked case and marking an installment missed SHALL NOT write the borrower's name or any note to application logs (AGENTS.md).

#### Scenario: AC-S8B-17 no personal data in logs
- **WHEN** an installment is marked missed and the feed is loaded with log capture on
- **THEN** the captured logs contain no borrower name

