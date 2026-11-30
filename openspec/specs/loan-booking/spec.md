# loan-booking Specification

## Purpose
Takes an approved loan from offer to a booked loan account: the offer and its simulated acceptance, a booking prepared by loan ops and approved by a different supervisor, an exact repayment schedule, a simulated disbursement, and protection against booking or paying out twice.
## Requirements
### Requirement: An approved application shows its offer and can be accepted
An Auto-approved or Approved application SHALL show its offer (amount, tenor, annual rate), and a loan officer SHALL be able to mark it accepted. For an Approved counter-offer the offer SHALL be the approved terms and the original request SHALL stay visible beside it. The acceptance is recorded as a simulated e-signature with who and when (LND-WF-009 and LND-DOC-005, Partial: no borrower app).

#### Scenario: AC-F1-18 the offer is shown for an auto-approved application
- **GIVEN** Maria's application is Auto-approved
- **WHEN** a loan officer opens it
- **THEN** the offer shows "150000.00", 24 months and 12.00% a year

#### Scenario: AC-F1-18 accepting the offer is recorded as simulated
- **WHEN** a loan officer marks Maria's offer accepted
- **THEN** the status becomes Offer accepted and the acceptance records the user, the time and the label simulated

#### Scenario: AC-F1-18 an application that is not approved cannot be accepted
- **WHEN** a loan officer marks an offer accepted on an application that is Declined, Referred, Recommended or Escalated
- **THEN** the answer is 409 and nothing changes

#### Scenario: AC-F2-18 the counter-offer is shown and accepted after approval
- **GIVEN** Joel's counter-offer is Approved at PHP 120,000.00 over 36 months
- **WHEN** a loan officer opens the case and marks the offer accepted
- **THEN** the offer shows "120000.00" over 36 months with the request "200000.00" beside it, and the status becomes Offer accepted

### Requirement: Loan ops prepares a booking for an accepted application
Only loan ops SHALL be able to prepare a booking, and only for an Offer accepted application. Preparing it moves the case to Pending booking approval and creates no loan account. Any other status SHALL be refused with 409 and no change, and any other role, the loan ops supervisor included, SHALL be refused with 403 and no change (LND-BKG-001, Partial: no conditions precedent or signed documents; A-S15A-1).

#### Scenario: AC-F1-19 preparing a booking waits for approval
- **GIVEN** an application at Offer accepted
- **WHEN** loan ops prepares the booking
- **THEN** the status is Pending booking approval and no loan account exists yet

#### Scenario: AC-F1-20 an application that is not accepted cannot be booked
- **WHEN** loan ops prepares a booking for an application that is Auto-approved but not accepted, or Declined
- **THEN** the answer is 409 and the status does not change

#### Scenario: AC-S15A-11 the supervisor cannot prepare a booking
- **GIVEN** an application at Offer accepted
- **WHEN** Ella Reyes, the supervisor, calls the prepare-booking action
- **THEN** the answer is 403 problem+json, the status stays Offer accepted and no history entry is written

### Requirement: The supervisor approves a booking, never its preparer
Only the loan ops supervisor SHALL approve a booking, and never the user who prepared it. The same user attempting both SHALL be refused with 403 and the booking SHALL stay pending (LND-WF-005, maker-checker). Because the supervisor cannot prepare (A-S15A-1), the check is a backstop that a test reaches by storing the supervisor as the preparer.

#### Scenario: AC-F1-21 a different supervisor approves
- **GIVEN** Marco prepared the booking
- **WHEN** Ella Reyes, the supervisor, approves it
- **THEN** the approval is accepted and the booking proceeds

#### Scenario: AC-F1-21 the preparer cannot approve their own booking
- **GIVEN** a prepared booking whose stored preparer is Ella
- **WHEN** Ella tries to approve it
- **THEN** the answer is 403 with a message about maker and checker, and the booking stays Pending booking approval

### Requirement: Approval books the loan in the simulated core
On approval the simulated core SHALL create a loan account and a repayment schedule, the application SHALL become Booked, and it SHALL hold the core account reference. The booked loan and its schedule SHALL be readable by the roles that may see the case (LND-BKG-002).

#### Scenario: AC-F1-22 approval books Maria's loan
- **GIVEN** Marco prepared Maria's booking
- **WHEN** Ella approves it
- **THEN** the application is Booked, it shows the loan account number, and the loan can be read with its schedule

#### Scenario: AC-F1-22 no loan account exists before approval
- **GIVEN** a booking waiting for approval
- **WHEN** its loan is requested
- **THEN** the answer is 404

### Requirement: The schedule is exact and reconciles to the centavo
The schedule SHALL use reducing balance at the annual rate divided by 12, a level instalment rounded half-up to the centavo, interest per period rounded half-up, and a last instalment that absorbs the remaining balance, so the instalments total exactly the principal plus the total interest (LND-BKG-002, assumption A5).

#### Scenario: AC-F1-23 Maria's schedule
- **WHEN** Maria's loan of "150000.00" over 24 months at 12.00% is booked
- **THEN** 23 instalments are "7061.02", the last is "7061.03", total interest is "19464.49", the total paid is "169464.49", and the balance after the last instalment is "0.00"

#### Scenario: AC-F1-23 the schedule reconciles for other amounts and tenors
- **WHEN** loans of "20000.00" over 6 months, "500000.00" over 60 months and "99999.99" over 37 months are booked
- **THEN** for each, the sum of the instalments equals the principal plus the sum of the interest to the centavo and the final balance is "0.00"

### Requirement: Approval records a simulated disbursement and the records agree
Approval SHALL also create a simulated disbursement for the loan. The case status, the decision record, the loan account, the schedule and the disbursement SHALL agree on the amount and the application id, and everything simulated SHALL be labelled so (LND-BKG-003, Partial: the borrower's account only).

#### Scenario: AC-F1-25 the records agree after booking
- **WHEN** Maria's loan is booked
- **THEN** the application, its decision record, the loan account, the schedule total and the disbursement all show the amount "150000.00" and the same application id

#### Scenario: AC-F1-25 the disbursement is labelled simulated
- **WHEN** the booked loan is read
- **THEN** the disbursement shows the label simulated

### Requirement: Booking approval is idempotent
Approving a booking SHALL require a client-supplied idempotency key. Repeating the request with the same key SHALL return the original result and create no second account or disbursement, including when requests arrive together. A different key for a booked application, or a key already used for another application, SHALL be refused (LND-BKG-004, ADR-004).

#### Scenario: AC-F1-26 a repeated request returns the original result
- **GIVEN** Ella approved a booking with key "k-1"
- **WHEN** the same approval is sent again with key "k-1"
- **THEN** the original result is returned and there is still exactly one loan account and one disbursement

#### Scenario: AC-F1-26 simultaneous identical requests book once
- **WHEN** ten identical approvals with the same key arrive at the same time
- **THEN** exactly one loan account, one schedule and one disbursement exist, and every request receives the same result

#### Scenario: AC-F1-27 a different key for a booked application is refused
- **GIVEN** the application is Booked
- **WHEN** an approval arrives with a new key
- **THEN** the answer is 409 and nothing is created

#### Scenario: AC-F1-26 a key already used for another application is refused
- **GIVEN** a key was used to book one application
- **WHEN** an approval for a different application arrives with the same key
- **THEN** the answer is 409 and nothing is created for the second application

#### Scenario: AC-F1-26 an approval without a key is rejected
- **WHEN** an approval arrives with no idempotency key
- **THEN** the answer is 422 and nothing changes

### Requirement: Money is exact on the wire and at rest
Every amount SHALL be an exact decimal with two decimals, stored without floating-point and returned as a decimal string, never as a JSON number, in applications, offers, loan accounts, schedules and disbursements (ADR-001 R1).

#### Scenario: AC-F1-24 amounts are decimal strings
- **WHEN** an application, a loan account and its schedule are read
- **THEN** every amount is a string with two decimals, such as "150000.00" and "7061.02"

#### Scenario: AC-F1-24 amounts with cents stay exact
- **WHEN** a loan of "20000.10" over 7 months is booked
- **THEN** every amount stored and returned keeps exactly two decimals, and the instalments total the principal plus the interest to the centavo

### Requirement: Booking uses the approved terms
Booking SHALL use the offer terms of the application, not its original request: the loan account principal, tenor and repayment schedule SHALL equal the approved amount and tenor (LND-BKG-002). The maker-checker, exact schedule, idempotency and agreement rules of F1 SHALL apply unchanged.

#### Scenario: AC-F2-19 Joel's loan is booked on the counter-offer
- **GIVEN** Joel's counter-offer of PHP 120,000.00 over 36 months is accepted, prepared by Marco and approved by Ella
- **WHEN** the loan is read
- **THEN** the principal is "120000.00", the tenor is 36 months, the schedule equals the schedule the core builds for those terms, and nothing in it uses PHP 200,000.00

#### Scenario: AC-F2-20 the F1 booking rules hold for the F2 case
- **GIVEN** Joel's accepted counter-offer
- **WHEN** Marco prepares and then tries to approve, and Ella approves twice with the same key and once with another key
- **THEN** Marco is refused 403, the first approval books once, the repeat returns the same loan, the other key is 409, the schedule reconciles to the centavo and the case, decision, account, schedule and disbursement agree

### Requirement: A core failure during booking leaves the application Booking failed
When the simulated core fails or times out while the supervisor approves a booking, the application SHALL become Booking failed after the bounded automatic retries (3 attempts in all, A21), the answer SHALL be 503 with a readable message, and no loan account, schedule or disbursement SHALL exist for a failure before the core commits. The approval, the preparer and the idempotency key SHALL stay on the booking request (LND-BKG-005, LND-IH-003).

#### Scenario: AC-S3-10 a core timeout leaves nothing in the core
- **GIVEN** an accepted and prepared booking and the core switch set to timeout
- **WHEN** Ella approves the booking with key "k-1"
- **THEN** the answer is 503, the status is Booking failed, and there is no loan account, no schedule row and no disbursement for the application

#### Scenario: AC-S3-10 the failed application appears in the exception queue
- **GIVEN** the application is Booking failed
- **WHEN** loan ops opens the Booking failed queue
- **THEN** the application is listed

#### Scenario: AC-S3-15 automatic retries stop at the bound
- **GIVEN** the core switch is set to outage with no call count
- **WHEN** Ella approves the booking
- **THEN** exactly 3 attempts are made, the status is Booking failed, and no further attempt happens until a person retries

#### Scenario: AC-S3-15 a failure that clears within the bound books normally
- **GIVEN** the core switch is set to outage for 2 calls
- **WHEN** Ella approves the booking
- **THEN** the third attempt succeeds and the status is Booked with one account, one schedule and one disbursement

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

### Requirement: A failed booking is retried safely with the same idempotency key
Loan ops SHALL retry a Booking failed application with `POST /applications/{id}/booking/retry`. The retry SHALL reuse the idempotency key stored on the booking request (a client key, if sent, SHALL match it) and the supervisor's existing approval, SHALL run the same bounded attempts, and SHALL book the loan exactly once: one account, one schedule, one disbursement, and the case, decision and core records agree. If the core had committed before the reply was lost, the retry SHALL find the existing account and create no second account or disbursement (LND-BKG-004, ADR-001 R3, ADR-004 R5, A22).

#### Scenario: AC-S3-11 a retry with the same key books once
- **GIVEN** the application is Booking failed after a core timeout and the switch is now off
- **WHEN** Marco retries the booking
- **THEN** the answer is 200, the status is Booked, and exactly one loan account, one schedule and one disbursement exist, with the same principal, tenor and account reference in the case, the decision record and the core

#### Scenario: AC-S3-11 a repeated retry creates nothing new
- **GIVEN** the retry above already booked the loan
- **WHEN** Marco retries again
- **THEN** the answer is 409 and there is still exactly one account and one disbursement

#### Scenario: AC-S3-11 simultaneous retries book once
- **GIVEN** a Booking failed application and the switch off
- **WHEN** five retries arrive at the same time
- **THEN** exactly one loan account and one disbursement exist, and every answer is either 200 or 409

#### Scenario: AC-S3-12 a failure after commit finds the existing account
- **GIVEN** the core switch was set to failure after commit and Ella's approval ended Booking failed, while the core already holds the account for the key
- **WHEN** the switch is set to off and Marco retries
- **THEN** the status is Booked, the loan shows the account that the core already held, and there is still exactly one account and one disbursement

#### Scenario: AC-S3-12 a different key on retry is refused
- **GIVEN** the application is Booking failed with key "k-1"
- **WHEN** Marco retries with the header Idempotency-Key "k-2"
- **THEN** the answer is 409 and nothing changes

### Requirement: Only loan ops can retry, and only a Booking failed application
Only loan ops SHALL retry a booking; the loan officer, the approver, the supervisor and Compliance SHALL get 403 and nothing SHALL change. A retry for an application that is not Booking failed (Approved, Pending booking approval, Booked, Declined) SHALL be refused with 409 and a clear message, and nothing SHALL change (LND-CMP-011, LND-BKG-004).

#### Scenario: AC-S3-21 other roles cannot retry
- **GIVEN** a Booking failed application
- **WHEN** a loan officer, an approver, the supervisor or Compliance calls the retry
- **THEN** each answers 403, the status is still Booking failed, and no history entry is added

#### Scenario: AC-S3-13 a retry on another status is refused
- **WHEN** loan ops retries an application that is Approved, Pending booking approval, Booked or Declined
- **THEN** each answers 409 with the message that only a Booking failed application can be retried, and nothing changes

#### Scenario: AC-S3-13 a retry for an unknown application
- **WHEN** loan ops retries an application id that does not exist
- **THEN** the answer is 404 and nothing is created

### Requirement: Maker-checker still holds after a failure
A retry SHALL NOT change who prepared or who approved the booking, and the preparer SHALL still be unable to approve it. Approving a Booking failed application through the approval action SHALL be refused (LND-WF-005, LND-CMP-011, A22).

#### Scenario: AC-S3-22 the preparer cannot approve, before or after a failure
- **GIVEN** a booking whose stored preparer is Ella, and another application that Marco prepared and Ella approved is Booking failed
- **WHEN** Ella approves the booking she is stored as having prepared, and Marco calls the approval action on the failed one
- **THEN** the first answers 403 (maker is not checker) and the second answers 403 (role), and nothing changes

#### Scenario: AC-S3-22 the approval action on a failed booking is refused
- **WHEN** Ella calls the approval action for a Booking failed application
- **THEN** the answer is 409 saying the booking is retried by loan ops, and nothing changes

#### Scenario: AC-S3-22 a retry keeps the preparer and the approver
- **GIVEN** Marco prepared and Ella approved a booking that failed
- **WHEN** Marco retries and the loan is booked
- **THEN** the booking request still names Marco as the preparer and Ella as the approver

### Requirement: A booking approval needs a key and a matching payload
A booking approval without an idempotency key SHALL be rejected with a field-level error. The same key sent for a different application (a different payload, A11) SHALL be rejected, and nothing SHALL be created (LND-BKG-004).

#### Scenario: AC-S3-26 an approval without a key is rejected
- **WHEN** Ella approves a prepared booking with no Idempotency-Key header, or with an empty one
- **THEN** the answer is 422 with the field "Idempotency-Key" in the error list and the status is still Pending booking approval

#### Scenario: AC-S3-26 the same key with a different application is rejected
- **GIVEN** key "k-1" booked one application
- **WHEN** Ella approves a different prepared application with key "k-1"
- **THEN** the answer is 409 and no account, schedule or disbursement exists for the second application

#### Scenario: AC-S3-26 a key longer than 200 characters is rejected
- **WHEN** Ella approves with a key of 201 characters
- **THEN** the answer is 422 and nothing changes

### Requirement: A replayed booking approval returns the stored loan with the offered terms
Repeating a booking approval with the same idempotency key for the same application SHALL return the stored loan, whose principal and tenor are the offered amount and tenor of the application, and SHALL create nothing new (LND-BKG-004, ADR-004 R4).

#### Scenario: AC-S3B-04 the replay carries the offered amount and tenor
- **GIVEN** an application approved at PHP 120,000.00 over 36 months and booked with key "k-1"
- **WHEN** Ella repeats the approval with key "k-1"
- **THEN** the answer equals the first one, its principal is PHP 120,000.00 and its tenor is 36 months, and no second account, schedule or disbursement exists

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

