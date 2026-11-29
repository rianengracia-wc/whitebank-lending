## ADDED Requirements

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

## MODIFIED Requirements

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

### Requirement: The seed provides the collector and four simulated delinquent loans
The seed SHALL add Jun Ramos and four simulated delinquent loans, one in each bucket, including Teresa Villanueva at 34 days past due, none linked to an F1, F2 or F6 application. Running the seed twice SHALL leave one of each. No seeder is added for booked loans: they come from F1 or F2 and the demo operator's mark (LND-IH-007).

#### Scenario: AC-S8A-20 the seed is complete and idempotent
- **WHEN** the seed runs twice
- **THEN** there is one Jun and four delinquent loans, one per bucket, with Teresa at 34 days past due, all labelled simulated

#### Scenario: AC-S8B-19 no booked-loan seed
- **WHEN** the seed has run on a fresh database
- **THEN** no installment is marked missed and no booked case exists
