## ADDED Requirements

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
`GET /queues/booking-failed` SHALL list Booking failed applications, oldest first, with the applicant, amount, tenor, time of the last failure, the number of attempts, the last failure reason and the idempotency key reference. Only loan ops and the supervisor SHALL read it; every other role SHALL get 403 (LND-BKG-005, LND-WF-002, Partial: no reconciliation report).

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
- **GIVEN** the supervisor Ella prepared a booking, and another application that Marco prepared and Ella approved is Booking failed
- **WHEN** Ella approves the booking she prepared, and Marco calls the approval action on the failed one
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
