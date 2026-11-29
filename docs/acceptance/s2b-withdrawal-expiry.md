# Withdrawal, cancellation and offer expiry (S2b)

Priority: Must = the requirement is not complete without it; Should = cut first if time runs short (the requirement is still whole, see the scope rule in [PLAN.md](../PLAN.md)).

Slice: S2b. Source: PRD LND-WF-012 ("Withdrawal, expiry and cancellation handling with configurable time limits"), with LND-WF-011 (history), LND-INT-007 (duplicate check, A13), LND-WF-005 (no action on a closed case), LND-PC-006 (config version pinned, P1).
Keys, roles and seeded users as in f1-auto-approve.md. AC ids use the S2B prefix. Staff only: the borrower never signs in (no `apps/web`), so a withdrawal is recorded by the loan officer on the borrower's behalf and an offer is accepted in the staff console (simulated acceptance, A9).
S/I/U = success / invalid input / unauthorized test required.

Definitions used below (assumptions A52 to A58 in assumptions.md):
- **Withdrawn**: the borrower asked to stop. **Cancelled**: the bank stopped it. Both are recorded by a loan officer with a reason; they differ only in the status and wording.
- **Withdrawable statuses** (both actions): Auto-approved, Referred, Recommended, Approved, Escalated, Offer accepted, Pending booking approval.
- **Not withdrawable**: Submitted (the automatic decision is still running), Booking failed (the core may already hold the account, so it is retried, not closed), Booked, Declined, Withdrawn, Cancelled, Expired, and any case escalated to Compliance (read-only, AC-S3-18).
- **Terminal statuses**: Withdrawn, Cancelled, Expired. A terminal case accepts no action and is closed for the duplicate check.
- **Offer validity**: a number of days in the rule set (seeded at 7). The offer made at auto-approval or approval expires that many days later. An offer expires only while it is unaccepted (Auto-approved or Approved).

## Withdrawal and cancellation
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S2B-01 | A loan officer withdraws an open case with a reason; the status becomes Withdrawn. | LND-WF-012 | S | Must |
| AC-S2B-02 | A loan officer cancels an open case with a reason; the status becomes Cancelled. | LND-WF-012 | S | Must |
| AC-S2B-03 | Withdraw and cancel work from every withdrawable status listed above, each tested. | LND-WF-012 | S | Must |
| AC-S2B-04 | From any status that is not withdrawable, withdraw and cancel answer 409 with a readable message and change nothing (no status change, no history entry). | LND-WF-012 | I | Must |
| AC-S2B-05 | A missing, blank or whitespace-only reason, or one over 500 characters, is rejected with 422 on the field "reason"; the case is unchanged. | LND-WF-012 | I | Must |
| AC-S2B-06 | Only a loan officer can withdraw or cancel. Approver, loan ops, supervisor, Compliance and the demo operator get 403, no token gets 401, and nothing changes. | LND-WF-012, LND-CMP-011 | U | Must |
| AC-S2B-07 | The history records the closure in the same unit of work: actor, time, action (Withdrawn or Cancelled), status before and after, and the reason. A failed closure leaves no entry. | LND-WF-011, LND-WF-012 | S | Must |
| AC-S2B-08 | Closing the same case twice, also two requests at the same time, succeeds once; the other answers 409 and the history has one closure entry. | LND-WF-012 | S, I | Should |

## Terminal status blocks everything
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S2B-09 | On a Withdrawn, Cancelled or Expired case every action answers 409 and changes nothing: recommend, approve, decline, accept offer, prepare booking, approve booking, retry booking, withdraw, cancel. No loan account, schedule or disbursement exists for a case closed before booking. | LND-WF-005, LND-WF-012 | I | Must |
| AC-S2B-10 | A terminal case is not in the referral queue, the approval queue or the Booking failed queue, and not in the loan ops list; the loan officer still finds it in the case list. | LND-WF-002, LND-WF-012 | S, U | Must |
| AC-S2B-11 | A terminal case is closed for the duplicate-open-application check: a new application for the same applicant and product is accepted after Withdrawn, Cancelled and Expired. An Escalated case still blocks (A33). | LND-INT-007, LND-WF-012 | S | Must |
| AC-S2B-12 | A terminal case stays readable by the loan officer with its decision, recommendation, history and closure reason; Compliance rules of AC-S3-19 are unchanged. | LND-WF-006, LND-WF-012 | S, U | Should |

## Offer expiry
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S2B-13 | The seeded rule set carries the offer validity in days (7). An auto-approved offer and an approved offer show an expiry time equal to the offer time plus that many days; a case with no offer shows none. | LND-WF-012 | S | Must |
| AC-S2B-14 | The validity is pinned with the rule-set version: an application keeps its validity when a newer rule set with another number is added (P1); a rule set without the setting uses 7 days. | LND-PC-006, LND-WF-012 | S | Must |
| AC-S2B-15 | An offer at or after its expiry cannot be accepted: the answer is 409 saying the offer has expired, and the case is Expired. Accepting one millisecond before the expiry still works. | LND-WF-012 | S, I | Must |
| AC-S2B-16 | An expired offer cannot be booked: booking cannot be prepared or approved for it, and no loan, schedule or disbursement exists. | LND-WF-012, LND-BKG-001 | I | Must |
| AC-S2B-17 | Reading the case, the case list or a queue after the expiry shows the case as Expired, never as an open offer. | LND-WF-012 | S | Must |
| AC-S2B-18 | Expiry writes one history entry per case: actor "system" (actor name "system"), action "Offer expired", status before and after, `note.expiredAt` (the offer's own expiry time, not the time of the read) and `note.validityDays` (the validity applied); repeated reads add no second entry. The closed case carries the closure reason "Offer validity elapsed" and no closing user. | LND-WF-011, LND-WF-012 | S | Must |
| AC-S2B-19 | An accepted offer does not expire (Offer accepted, Pending booking approval, Booking failed, Booked stay as they are), and a case with no offer yet (Referred, Recommended, Escalated) does not expire. | LND-WF-012 | S | Must |

## Screen
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S2B-20 | The case view offers Withdraw and Cancel to a loan officer on a withdrawable case only, each behind a confirmation dialog that requires a reason; other roles and other statuses do not see them. The API remains the authority (AC-S2B-06). | LND-WF-012 | UI test | Must |
| AC-S2B-21 | The case view shows the three new statuses with their own labels, the closure reason, who and when, and the offer expiry time on an open offer; the history panel shows the closure and expiry entries. | LND-WF-012, LND-WF-011 | UI test | Must |
| AC-S2B-22 | The new actions and messages are usable at phone and desktop widths without horizontal scrolling or hidden actions. | Mechanics responsive application | UI test at two widths | Should |

## Regression
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S2B-23 | The F1, F2 and F6 acceptance suites (f1-auto-approve.md, f2-referral.md, s3-hardening.md) are unchanged and pass. | n/a | S | Must |

## Not in this slice (named in docs/deferrals.md)
Borrower-initiated withdrawal in a borrower app (S7), notifications of expiry (LND-NTF), an editor for the validity setting (S9 rest), reminder-before-expiry and application-stage inactivity limits (no PRD requirement beyond LND-WF-012's offer validity as scoped here), and any scheduled sweeper (expiry is applied when a case is read or acted on, A56).
