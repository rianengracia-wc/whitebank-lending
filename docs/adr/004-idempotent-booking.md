# ADR-004: Idempotent booking and disbursement

Status: Accepted (2026-11-28)

## Context
Loan operations and Finance will not accept a loan booked twice or a duplicate disbursement. Retries after a timeout or a failure must be safe (ADR-001 R3, LND-BKG-004).

## Decision
- R1: A booking approval carries a client-supplied idempotency key. A request without one is rejected.
- R2: The database enforces uniqueness of (tenant, key) and of the application id on the booking.
- R3: Booking runs in one transaction: lock the application row, check its status, create the account, schedule, disbursement and history entry.
- R4: A replay with the same key for the same application returns the stored result; the same key for a different application (the "different payload"), or a different key for an already booked application, is refused. Amended 2026-11-29: the approval request has no body and the offered terms are frozen once approved, so no payload fingerprint is stored; add one if the request ever carries a body.
- R5: The simulated core adapter is itself idempotent on the key, so a retry after "core committed, reply lost" finds the existing account and creates nothing new.
- R6: Concurrency is limited to one Postgres instance (row lock plus unique key). No distributed locks and no outbox are built; this limitation is documented.

## Alternatives considered
- Server-derived key (hash of the request): rejected, two legitimate bookings with equal data would collide and the client could not control retries.
- Application-level lock only: rejected, it does not survive concurrent requests; the unique constraint is the real guard.

## Consequences
Duplicates are impossible at the database level and demonstrable with a concurrent-request test. Cost: clients must generate and keep keys.

## Reconsider if
The service runs on more than one database instance, or the real core exposes its own idempotency semantics.
