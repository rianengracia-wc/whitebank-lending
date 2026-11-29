## Purpose
Makes the approved terms, not the original request, the offer the borrower is shown and the loan is booked on, while keeping the original request untouched for the record.

## ADDED Requirements

### Requirement: The approved terms are the offer and the request is kept
When an approver approves a counter-offer, the application SHALL hold the approved amount and tenor as its offer, and SHALL keep the requested amount and tenor unchanged. Both sets of terms SHALL be readable on the case (LND-WF-009, Partial: staff-marked simulated acceptance).

#### Scenario: AC-F2-12 the offer differs from the request
- **GIVEN** Joel requested PHP 200,000.00 over 36 months and Rina approved a counter-offer of PHP 120,000.00 over 36 months
- **WHEN** a loan officer reads the case
- **THEN** the offer is PHP 120,000.00 over 36 months at 12.00% a year and the request is still PHP 200,000.00 over 36 months

#### Scenario: AC-F2-12 approving a recommendation to approve keeps the requested terms
- **GIVEN** a Recommended application whose recommendation is approve as requested
- **WHEN** the approver approves it
- **THEN** the offer equals the requested amount and tenor

### Requirement: An offer can be accepted only after approval
The offer SHALL be marked accepted (a simulated acceptance, assumption A9) only when the application is Approved or Auto-approved. Marking it accepted before approval SHALL be refused with 409 and nothing SHALL change (LND-WF-009).

#### Scenario: AC-F2-18 the counter-offer is accepted after approval
- **GIVEN** Joel's counter-offer is Approved
- **WHEN** Paolo marks the offer accepted
- **THEN** the application is Offer accepted and the acceptance records Paolo, the time and the label simulated

#### Scenario: AC-F2-18 acceptance before approval is refused
- **WHEN** a loan officer marks the offer accepted on an application that is Referred, Recommended, Escalated or Declined
- **THEN** each answer is 409 and nothing changes
