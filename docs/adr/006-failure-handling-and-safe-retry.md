# ADR-006: Failure handling and safe retry

Status: Accepted (2026-11-29)

## Context
An external service can be down, slow or wrong, and the core can fail before or after it commits (LND-IH-003, LND-BKG-005, LND-NFR-005; Mechanics 6.1). The bank loses nothing if an application is kept and a person decides; it loses money if a loan is booked twice.

## Decision
- R1: Every call to the bureau, KYC/AML and core goes through one integration helper: a timeout per call (2 s), at most 3 attempts for an outage or a timeout with a short pause, a check of the reply against its contract, then a typed `PortUnavailableError` with the attempt count. A malformed reply is not retried (A43).
- R2: An unavailable bureau or KYC/AML never fails the request and never approves. The application is saved first, then decided; the outcome is a referral with a code-owned reason (RF_BUREAU_UNAVAILABLE, RF_KYC_UNAVAILABLE), no score when the bureau was not consulted, and a decision record that marks the service as not consulted (A42). A knockout that the available data decides still declines.
- R3: A core failure during a booking approval leaves the application in Booking failed, with the approval and the idempotency key kept, after the bounded automatic attempts. Loan ops retries with the stored key; the retry books once. A failure after the core committed is recovered because the core is idempotent on the key (ADR-004 R5): the retry finds the account and creates no second one (A45).
- R4: Every failed attempt and every retry is a history entry with the actor, the attempt number, the outcome and the key reference.
- R5: Simulated failures are switched on through the dev endpoint, by the demo operator only, only in demo mode (ADR-002 R3, R5; A40).

## Alternatives considered
- Retry inside each adapter: rejected, a real adapter would have to copy the policy.
- A background job that retries bookings: rejected for the MVP; a person decides after the bounded attempts, and no outbox exists (ADR-004 R6).
- A circuit breaker: rejected for the MVP; LND-IH-003 stays Partial.

## Consequences
An outage costs a referral, not an application; a failed booking is visible and retryable, never duplicated. Cost: a booking approval can hold its transaction for the bounded attempts (about 6.6 s with the defaults), and the switches live in one API process.

## Reconsider if
More than one API instance runs, a real provider brings its own retry semantics, or a reconciliation report is built (S10).

Reviewed 2026-11-30 (S6c, LND-BKG-005): the third trigger was met when the reconciliation report was built, and R1 to R5 stand unchanged. The report is a read-only consistency check of our own records (A-S6C-1) shown to loan ops and the supervisor; it changes neither the bounded attempts, the stored key, the retry nor the history entries, and a retry by loan ops stays the only repair of a Booking failed case. It does not compare with the core because the core port has no list or read method (docs/deferrals.md); reconsider R3 and this ADR when a real core adapter adds one, or when a repair action on a difference is designed.
