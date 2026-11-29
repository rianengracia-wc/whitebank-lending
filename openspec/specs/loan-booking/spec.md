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
Loan ops or the supervisor SHALL be able to prepare a booking only for an Offer accepted application. Preparing it moves the case to Pending booking approval and creates no loan account. Any other status SHALL be refused with 409 and no change (LND-BKG-001, Partial: no conditions precedent or signed documents).

#### Scenario: AC-F1-19 preparing a booking waits for approval
- **GIVEN** an application at Offer accepted
- **WHEN** loan ops prepares the booking
- **THEN** the status is Pending booking approval and no loan account exists yet

#### Scenario: AC-F1-20 an application that is not accepted cannot be booked
- **WHEN** loan ops prepares a booking for an application that is Auto-approved but not accepted, or Declined
- **THEN** the answer is 409 and the status does not change

### Requirement: The supervisor approves a booking, never its preparer
Only the loan ops supervisor SHALL approve a booking, and never the user who prepared it. The same user attempting both SHALL be refused with 403 and the booking SHALL stay pending (LND-WF-005, maker-checker).

#### Scenario: AC-F1-21 a different supervisor approves
- **GIVEN** Marco prepared the booking
- **WHEN** Ella Reyes, the supervisor, approves it
- **THEN** the approval is accepted and the booking proceeds

#### Scenario: AC-F1-21 the preparer cannot approve their own booking
- **GIVEN** Ella prepared the booking herself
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

