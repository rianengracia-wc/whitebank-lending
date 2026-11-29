# ADR-007: Case closure and lazy offer expiry

Status: Accepted (2026-11-30)

## Context
LND-WF-012 asks for withdrawal, cancellation and expiry with configurable time limits. Until S2b only Declined and Booked closed a case, so a stopped case blocked a new application for the same applicant and product (A13), stayed in the queues, and an old offer could still be accepted and booked. The MVP has no job runner or outbox (ADR-004 R6), no borrower channel, and one API instance.

## Decision
- R1: Withdrawn (the borrower asked to stop), Cancelled (the bank stopped) and Expired (the offer lapsed) are terminal statuses. They are closed for the duplicate-open-application check, leave every queue, and refuse every action with 409. A loan officer closes a case, with a reason, from Auto-approved, Referred, Recommended, Approved, Escalated, Offer accepted or Pending booking approval. Submitted (the decision is running), Booking failed (the core may hold the account, ADR-006 R3), Booked, Declined and any case under Compliance review cannot be closed.
- R2: A closure is one transaction: the application row is locked, the status and closure columns change, and one history entry (actor, time, reason, status before and after) is written with them (ADR-005). The role rule is enforced in the controller and again in the service (ADR-003 R2).
- R3: The offer validity is a number of days in the rule-set config (`offerValidityDays`, seeded at 7, default 7). It is pinned to the application with the rule-set version (P1), and the expiry time is stored on the application when the offer is made. An offer expires only while it is unaccepted (Auto-approved or Approved); an accepted offer has no time limit.
- R4: Expiry is lazy. One sweep statement moves every unaccepted offer at or past its expiry time to Expired and writes one system history entry per case. It runs at the start of the case list, case, history and decision reads, the referral, approval and Booking failed queues, application creation, and the offer, booking and closure actions. `FOR UPDATE` in a common table expression makes a concurrent sweep find the rows already expired, so a case gets one entry. Accepting an offer also compares the expiry time with the clock inside its own transaction, so an offer that lapses while the request waits for the row lock is refused.

## Alternatives considered
- A scheduled job that expires offers: rejected for the MVP, no runner exists and a job adds a failure mode with no demo value. R4 is written so the read-time calls can be dropped when one is added.
- Compute "expired" when a case is read without writing it: rejected, the status, the queues and the duplicate check would disagree.
- A tenant setting for the validity: rejected, tenant settings are versioned for branding and are not pinned per application.
- Allow closing Submitted or Booking failed: rejected, the first races the decision step and the second can hide an account the core already holds.

## Consequences
A finished case is visibly finished and no longer blocks a new application. Cost: some reads write (a sweep on a GET), so under load reads can contend with accepts; if the sweep throws, every read that calls it answers 500 until the cause is fixed (it is idempotent). A report computed from SQL alone can count an expired offer until the next read. An offer made before S2b has no expiry and never lapses. A deployed database keeps its stored rule set, which has no `offerValidityDays`, so it uses the default of 7 days until a rule set that carries the value is published.

## Reconsider if
A job runner exists, more than one API instance runs, a borrower channel lets the borrower withdraw or accept, or reports must count expired offers without a read first.
