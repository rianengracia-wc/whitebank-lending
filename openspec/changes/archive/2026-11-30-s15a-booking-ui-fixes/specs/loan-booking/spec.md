## MODIFIED Requirements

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
