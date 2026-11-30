## MODIFIED Requirements

### Requirement: The Booking failed exception queue is for loan ops and the supervisor
`GET /queues/booking-failed` SHALL list Booking failed applications, oldest first, with the applicant, amount, tenor, time of the last failure, the number of attempts, the last failure reason and the idempotency key reference. Only loan ops and the supervisor SHALL read it; every other role SHALL get 403 (LND-BKG-005, LND-WF-002; the reconciliation report of LND-BKG-005 is the separate route below).

#### Scenario: AC-S3-23 loan ops and the supervisor read the queue
- **GIVEN** one application is Booking failed
- **WHEN** loan ops and then the supervisor open the queue
- **THEN** each sees the application with its attempts and last failure reason

#### Scenario: AC-S3-23 other roles are refused
- **WHEN** a loan officer, an approver or Compliance opens the queue
- **THEN** each answers 403 and a call without a token answers 401

#### Scenario: AC-S3-23 a booked application leaves the queue
- **GIVEN** a Booking failed application that is then retried successfully
- **WHEN** loan ops opens the queue
- **THEN** it is no longer listed

## ADDED Requirements

### Requirement: The reconciliation report checks every booking case against our own records
`GET /queues/booking-reconciliation` SHALL check every booking case (an application that has a booking request, a loan account or a disbursement, or whose status is Pending booking approval, Booking failed or Booked) by comparing its status, decision record, booking request, loan account, repayment schedule and disbursement, and SHALL list each case where they disagree once, with every finding. A finding SHALL have a code, a plain sentence and the expected and found values, money as decimal strings. The codes SHALL be `BOOKED_NO_ACCOUNT`, `ACCOUNT_BEFORE_BOOKED`, `TERMS_MISMATCH`, `SCHEDULE_MISMATCH`, `DISBURSEMENT_MISMATCH`, `BOOKING_REQUEST_MISMATCH` and `DECISION_MISMATCH`. Amounts SHALL be compared exactly, with no float and no tolerance. The body SHALL give the number of cases checked and the number consistent, list the cases with differences in a fixed order (oldest case first, then id), and say `simulated: true` and that it checks our own stored records and not the core. Each case SHALL carry the applicant name, which the Booking failed queue already shows to the same two roles, and no idempotency key, note or user name. With no booking case it SHALL answer 200 with zero counts and empty lists (LND-BKG-005, LND-IH-007).

#### Scenario: AC-S6C-01 a booked loan is consistent
- **GIVEN** Maria's loan was booked through the API
- **WHEN** loan ops reads the reconciliation report
- **THEN** Maria's case is counted as checked and consistent and `mismatches` is empty

#### Scenario: AC-S6C-01 a counter-offer booking is consistent
- **GIVEN** Joel's counter-offer of "120000.00" over 36 months was booked
- **WHEN** the report is read
- **THEN** Joel's case is consistent and the loan is compared with the approved terms, not the request of "200000.00"

#### Scenario: AC-S6C-02 a booked case without a loan account is reported
- **GIVEN** an application with status Booked and no loan account
- **WHEN** the report is read
- **THEN** the case is listed with `BOOKED_NO_ACCOUNT`

#### Scenario: AC-S6C-02 a loan account number that differs from the booking request is reported
- **GIVEN** a Booked case whose booking request holds a loan account number other than its loan account's
- **WHEN** the report is read
- **THEN** the case is listed with `BOOKING_REQUEST_MISMATCH` showing both numbers

#### Scenario: AC-S6C-03 a loan account while the status is not Booked is reported
- **GIVEN** the core switch is at failure after commit and Ella approves a booking
- **WHEN** the answer is 503, the status is Booking failed, and the report is read
- **THEN** the case is listed with `ACCOUNT_BEFORE_BOOKED`

#### Scenario: AC-S6C-03 the retry clears the finding
- **GIVEN** the case above and the switch back to off
- **WHEN** loan ops retries and the report is read again
- **THEN** the application is Booked and the case is consistent

#### Scenario: AC-S6C-04 terms that differ are reported with the values
- **GIVEN** a Booked case whose loan account principal is "149999.99" and whose offered amount is "150000.00"
- **WHEN** the report is read
- **THEN** the case is listed with `TERMS_MISMATCH`, expected "150000.00" and found "149999.99"

#### Scenario: AC-S6C-05 a schedule that is off by one centavo is reported
- **GIVEN** a Booked case whose schedule instalments total one centavo less than the account's total paid
- **WHEN** the report is read
- **THEN** the case is listed with `SCHEDULE_MISMATCH`

#### Scenario: AC-S6C-05 a correct schedule is not flagged
- **GIVEN** loans of "20000.10" over 7 months and "99999.99" over 37 months booked through the API
- **WHEN** the report is read
- **THEN** neither case has a `SCHEDULE_MISMATCH` and both are consistent

#### Scenario: AC-S6C-05 a missing schedule, a wrong row count and a non-zero last balance are reported
- **GIVEN** three Booked cases: one with no schedule rows, one with one row fewer than the tenor, one whose last balance is "0.01"
- **WHEN** the report is read
- **THEN** each is listed with `SCHEDULE_MISMATCH`

#### Scenario: AC-S6C-06 a disbursement that does not agree is reported
- **GIVEN** a Booked case with no disbursement, one with a disbursement amount that differs from the principal, and one whose disbursement account number differs from the loan account's
- **WHEN** the report is read
- **THEN** each is listed with `DISBURSEMENT_MISMATCH`

#### Scenario: AC-S6C-07 a booking request that does not fit the status is reported
- **GIVEN** a Booked case whose request is not approved, a Booking failed case whose request is not failed, and a Pending booking approval case whose request is not pending
- **WHEN** the report is read
- **THEN** each is listed with `BOOKING_REQUEST_MISMATCH`

#### Scenario: AC-S6C-08 a decision record problem is reported
- **GIVEN** a Booked case with no decision record, one whose decision record outcome is decline, one whose decision record requested amount differs from the application's, and one with a refer outcome and no approved approval
- **WHEN** the report is read
- **THEN** each is listed with `DECISION_MISMATCH`

#### Scenario: AC-S6C-09 a case with several problems is listed once with every finding
- **GIVEN** a Booked case with no disbursement and a schedule that does not total
- **WHEN** the report is read twice with no change in between
- **THEN** the case appears once with a `SCHEDULE_MISMATCH` and a `DISBURSEMENT_MISMATCH` finding, each with expected and found values, and the two bodies are the same apart from `generatedAt`

#### Scenario: AC-S6C-11 no booking case gives an empty report
- **GIVEN** no application has a booking request, loan account or disbursement and none is Pending booking approval, Booking failed or Booked
- **WHEN** the report is read
- **THEN** the answer is 200 with zero counts, empty lists and `simulated: true`

#### Scenario: AC-S6C-13 the report is labelled and carries no more personal data than the queue
- **WHEN** the report is read
- **THEN** `simulated` is true, the body says it checks our own stored records and not the core, each case row carries the applicant name that the queue shows, and no idempotency key, note or user name appears anywhere in it

### Requirement: The reconciliation report summarises Booking failed cases and their retry outcome
The report SHALL summarise the cases that have a "Booking failed" entry in the case history: how many ever failed, how many are still failed and how many were booked after a retry, and for each its attempts and last failure reason from the booking request and its retry outcome, `still_failed` for status Booking failed, `booked_after_retry` for Booked, and `other` with the status named for any other status. A retry that fails again SHALL leave the case `still_failed` with its attempts raised (LND-BKG-005, LND-IH-003).

#### Scenario: AC-S6C-10 a failed booking that a retry booked
- **GIVEN** a booking that failed with the core on timeout and was retried successfully by loan ops
- **WHEN** the report is read
- **THEN** the summary counts one case that failed, none still failed and one booked after retry, and the case shows its attempts and the last failure reason

#### Scenario: AC-S6C-10 a retry that fails again stays failed
- **GIVEN** a Booking failed case with 3 attempts and a retry that fails again
- **WHEN** the report is read
- **THEN** the case is `still_failed` with more than 3 attempts, equal to the attempts stored on its booking request (a malformed reply is not retried, so the number added depends on the failure mode, A43), the summary counts it as still failed, and it is also in the Booking failed queue

### Requirement: The reconciliation report is read-only and for loan ops and the supervisor
Only loan ops and the loan ops supervisor SHALL read `GET /queues/booking-reconciliation`, enforced by the backend with the same two-role guard as the Booking failed queue (the roles that hold `view_booking_failed_queue`); the loan officer, approver, Compliance, Collections, demo operator, credit risk manager and tenant administrator SHALL get 403 and a request with no token 401. The route SHALL accept GET only. Reading it SHALL write nothing: no row, no `updated_at`, no case-history entry and no expiry sweep. No role SHALL gain or lose an action (LND-BKG-005, LND-CMP-011, ADR-003).

#### Scenario: AC-S6C-14 loan ops and the supervisor can read it
- **WHEN** Marco (loan ops) and Ella (the supervisor) read the report
- **THEN** both get 200

#### Scenario: AC-S6C-14 every other role is refused
- **WHEN** the loan officer, approver, Compliance, Collections, demo operator, credit risk manager and tenant administrator read it, and a request arrives with no token
- **THEN** the roles get 403 and the request without a token gets 401

#### Scenario: AC-S6C-15 no write method is accepted
- **WHEN** POST, PUT, PATCH and DELETE are sent to the route
- **THEN** each is rejected and no booking request, loan account, schedule row or disbursement changes

#### Scenario: AC-S6C-12 reading the report changes nothing
- **GIVEN** a Booking failed case, a Booked case and an unaccepted offer past its validity
- **WHEN** the report is read
- **THEN** every table row count, every `updated_at` and the case history are the same as before, and the lapsed offer is still not Expired

#### Scenario: AC-S6C-17 booking and retry behave as before
- **WHEN** the F1, F2 and F6 booking scenarios run (approve, repeat, other key, timeout, failure after commit, retry)
- **THEN** every outcome, status and history entry is the same as before this change
