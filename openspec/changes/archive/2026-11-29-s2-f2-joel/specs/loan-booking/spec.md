## MODIFIED Requirements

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

## ADDED Requirements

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
