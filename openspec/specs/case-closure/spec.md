# case-closure Specification

## Purpose
Lets a loan officer stop an open case (withdraw or cancel it with a reason) and makes an unaccepted offer lapse after its validity period, so a finished case leaves the queues, blocks every action and no longer blocks a new application for the same applicant and product.
## Requirements
### Requirement: A loan officer withdraws or cancels an open case with a reason
A loan officer SHALL be able to withdraw (the borrower asked to stop) or cancel (the bank stopped it) a case that is Auto-approved, Referred, Recommended, Approved, Escalated, Offer accepted or Pending booking approval. The case SHALL become Withdrawn or Cancelled. A reason of 1 to 500 characters, not only whitespace, SHALL be required; a missing, blank or longer reason SHALL be rejected with 422 on the field "reason" and the case SHALL stay unchanged (LND-WF-012).

#### Scenario: AC-S2B-01 a withdrawal closes the case
- **GIVEN** an application that is Referred
- **WHEN** a loan officer withdraws it with the reason "Borrower found another lender"
- **THEN** the status is Withdrawn and the case shows the reason

#### Scenario: AC-S2B-02 a cancellation closes the case
- **GIVEN** an application that is Approved
- **WHEN** a loan officer cancels it with the reason "Bank policy changed"
- **THEN** the status is Cancelled and the case shows the reason

#### Scenario: AC-S2B-03 every withdrawable status can be closed
- **GIVEN** one application in each of Auto-approved, Referred, Recommended, Approved, Escalated, Offer accepted and Pending booking approval
- **WHEN** a loan officer withdraws each, and then cancels another one in each status
- **THEN** every call succeeds and the status is Withdrawn or Cancelled

#### Scenario: AC-S2B-04 a status that cannot be closed answers 409
- **GIVEN** an application that is Submitted, Booking failed, Booked, Declined, Withdrawn, Cancelled or Expired, or one escalated to Compliance
- **WHEN** a loan officer withdraws or cancels it
- **THEN** the answer is 409 with a readable message, the status is unchanged and no history entry is added

#### Scenario: AC-S2B-05 the reason is required
- **WHEN** a loan officer withdraws a case with no reason, a blank reason, a reason of only spaces or a reason of 501 characters
- **THEN** the answer is 422 naming the field "reason" and the case is unchanged

### Requirement: Only a loan officer closes a case
The API SHALL allow withdraw and cancel to the loan officer only. Approver, loan ops, supervisor, Compliance and the demo operator SHALL be refused with 403, a request without a token with 401, and the case SHALL stay unchanged.

#### Scenario: AC-S2B-06 other roles are refused
- **GIVEN** an open case
- **WHEN** an approver, loan ops, the supervisor, Compliance and the demo operator each try to withdraw and to cancel it
- **THEN** each answer is 403 and the status is unchanged

#### Scenario: AC-S2B-06 no token is refused
- **WHEN** a request to withdraw a case carries no token
- **THEN** the answer is 401

### Requirement: Every closure is written to the case history with its reason
Withdrawing and cancelling SHALL append exactly one history entry in the same unit of work as the status change, with the actor, the time, the action (Withdrawn or Cancelled), the status before and after, and the reason. A closure that fails SHALL leave no entry (LND-WF-011).

#### Scenario: AC-S2B-07 the history shows who, when and why
- **GIVEN** a loan officer has withdrawn a Recommended case with a reason
- **WHEN** the history is read
- **THEN** the last entry names the loan officer, the time, the action "Withdrawn", the status change Recommended to Withdrawn and the reason

#### Scenario: AC-S2B-07 a failed closure leaves no entry
- **GIVEN** a closure whose history write fails
- **WHEN** the request is made
- **THEN** the case keeps its status and has no closure entry

#### Scenario: AC-S2B-08 a second closure is refused
- **GIVEN** two loan officer requests to withdraw the same case at the same time, and then a third later
- **WHEN** they are processed
- **THEN** one succeeds, the others answer 409, and the history has one closure entry

### Requirement: A closed or expired case accepts no further action
A Withdrawn, Cancelled or Expired case SHALL refuse recommend, approve, decline, accept offer, prepare booking, approve booking, retry booking, withdraw and cancel with 409, and SHALL change nothing. No loan account, schedule or disbursement SHALL exist for a case closed before booking (LND-WF-005, LND-WF-012).

#### Scenario: AC-S2B-09 every action is refused on a terminal case
- **GIVEN** a case that is Withdrawn, one that is Cancelled and one that is Expired
- **WHEN** each action in the list above is tried by a role that may normally do it
- **THEN** every answer is 409 and the status, history and records are unchanged

#### Scenario: AC-S2B-09 a closure in the middle of booking stops the booking
- **GIVEN** a case that is Pending booking approval and then cancelled by a loan officer
- **WHEN** the supervisor tries to approve the booking
- **THEN** the answer is 409 and no loan account, schedule or disbursement exists

### Requirement: A closed case leaves the work queues and frees the duplicate check
A terminal case SHALL NOT appear in the referral queue, the approval queue, the Booking failed queue or the loan ops list; the loan officer SHALL still find it in the case list and read it with its decision, recommendation, history and closure reason. A new application for the same applicant and product SHALL be accepted after the earlier one is Withdrawn, Cancelled or Expired; an Escalated case SHALL still block it (LND-INT-007, A33).

#### Scenario: AC-S2B-10 queues no longer show the case
- **GIVEN** a Referred case, a Recommended case and an Offer accepted case, each then withdrawn
- **WHEN** the loan officer, the approver and loan ops read their queues and lists
- **THEN** none of them lists the closed cases in a queue, loan ops cannot open them (403), and the loan officer finds them in the case list

#### Scenario: AC-S2B-11 a new application is allowed after closure
- **GIVEN** Maria's earlier application is Withdrawn, and in other runs Cancelled or Expired
- **WHEN** a loan officer creates a new application for her for the same product
- **THEN** it is accepted

#### Scenario: AC-S2B-11 an Escalated case still blocks
- **GIVEN** Maria's earlier application is Escalated
- **WHEN** a loan officer creates a new application for her for the same product
- **THEN** the answer is 409

#### Scenario: AC-S2B-12 a closed case stays readable
- **GIVEN** a Withdrawn case that was Recommended
- **WHEN** the loan officer opens it
- **THEN** the decision, recommendation, history and the closure reason are shown, and a case escalated to Compliance keeps the Compliance rules of AC-S3-19

### Requirement: An offer has a validity period from the rule set
The rule set SHALL carry the offer validity in days (`offerValidityDays`, seeded at 7). When an offer is made, at auto-approval or at approval, the case SHALL get an expiry time equal to that moment plus the validity, and the offer SHALL show it. A case with no offer SHALL show none. The validity SHALL be the one in the rule-set version pinned to the application, so a newer rule set does not change an existing application; a rule set without the setting SHALL give 7 days (LND-WF-012, LND-PC-006).

#### Scenario: AC-S2B-13 an auto-approved offer shows its expiry
- **GIVEN** the seeded rule set with a validity of 7 days
- **WHEN** Maria's application is auto-approved and a loan officer opens it
- **THEN** the offer shows an expiry time 7 days after the decision, and a Referred case shows none

#### Scenario: AC-S2B-13 an approved counter-offer shows its expiry from the approval
- **GIVEN** Joel's counter-offer is approved
- **WHEN** a loan officer opens the case
- **THEN** the offer shows an expiry time 7 days after the approval, not after the referral

#### Scenario: AC-S2B-14 the validity is pinned with the rule-set version
- **GIVEN** an application pinned to a rule set with a validity of 7 days
- **WHEN** a newer rule set with 3 days is added and the offer is made
- **THEN** the expiry is 7 days after the offer, and an application created after the new rule set gets 3 days

#### Scenario: AC-S2B-14 a rule set without the setting gives 7 days
- **GIVEN** an application pinned to a rule set with no `offerValidityDays`
- **WHEN** its offer is made
- **THEN** the expiry is 7 days after the offer

### Requirement: An expired offer cannot be accepted or booked
An offer that is not yet accepted (case Auto-approved or Approved) SHALL expire at its expiry time: at or after that instant the case SHALL be Expired, accepting it SHALL answer 409 saying the offer has expired, and no booking SHALL be prepared or approved for it. An acceptance one millisecond before the expiry time SHALL still work (LND-WF-012).

#### Scenario: AC-S2B-15 accepting an expired offer is refused
- **GIVEN** an Auto-approved case whose expiry time has passed
- **WHEN** a loan officer marks the offer accepted
- **THEN** the answer is 409 saying the offer has expired and the case is Expired

#### Scenario: AC-S2B-15 the boundary
- **GIVEN** an Approved case with an expiry time T
- **WHEN** a loan officer accepts it just before T, and in another case at T
- **THEN** the first becomes Offer accepted and the second is refused and Expired

#### Scenario: AC-S2B-16 an expired offer cannot be booked
- **GIVEN** an Approved case whose offer has expired
- **WHEN** loan ops tries to prepare a booking and the supervisor to approve one
- **THEN** both answer 409 and no loan account, schedule or disbursement exists

### Requirement: Expiry is applied when a case is read or acted on
Whenever a case, the case list, a queue, or an action on a case is requested, the system SHALL first move every case whose unaccepted offer has expired to Expired and write one history entry for each, with the actor "system", the action "Offer expired", the status before and after, the expiry time (`note.expiredAt`, the offer's own expiry time) and the validity applied (`note.validityDays`). The case SHALL carry the closure reason "Offer validity elapsed" and no closing user. A repeated read SHALL add no second entry. An accepted offer (Offer accepted, Pending booking approval, Booking failed, Booked) and a case with no offer (Referred, Recommended, Escalated) SHALL NOT expire (LND-WF-012, LND-WF-011).

#### Scenario: AC-S2B-17 a read shows the case as Expired
- **GIVEN** an Auto-approved case whose expiry time has passed
- **WHEN** a loan officer reads the case, the case list or a queue
- **THEN** it is shown as Expired, not as an open offer

#### Scenario: AC-S2B-18 one history entry, written by the system
- **GIVEN** an expired offer that is read three times
- **WHEN** the history is read
- **THEN** it has exactly one "Offer expired" entry with actor "system", the status change to Expired, the expiry time and the validity

#### Scenario: AC-S2B-19 accepted offers and cases without an offer do not expire
- **GIVEN** cases that are Offer accepted, Pending booking approval, Booking failed, Booked, Referred, Recommended and Escalated, all older than the validity
- **WHEN** they are read
- **THEN** none of them changes status

