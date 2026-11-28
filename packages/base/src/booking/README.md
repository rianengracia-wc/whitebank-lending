# Booking

Offer acceptance, booking preparation and approval (spec `loan-booking`, ADR-004). `BookingService` is exported for reuse (S3).

## Flow

| Step | Route | Role | From status | To status |
|---|---|---|---|---|
| Accept offer (simulated e-signature) | `POST /applications/:id/accept-offer` | loan officer | Auto-approved | Offer accepted |
| Prepare booking | `POST /applications/:id/booking` | loan ops, supervisor | Offer accepted | Pending booking approval |
| Approve booking | `POST /applications/:id/booking/approve` (`Idempotency-Key` header) | supervisor | Pending booking approval | Booked |
| Read the loan | `GET /applications/:id/loan` | roles that may see the case | n/a | n/a |

Write routes answer 409 by state (the state decides, never visibility); the loan read answers 403 to loan ops before Offer accepted and 404 until the loan exists. Every write runs in one transaction and appends a history entry in it.

## Approval, in order (one transaction)

1. Lock the application row (`SELECT ... FOR UPDATE`). Concurrent requests for the same application wait here.
2. Already approved with the same key: return the stored loan (replay, nothing created).
3. Booked with a different key, or the key belongs to another application: 409.
4. Status must be Pending booking approval, else 409.
5. The approver must not be the preparer, else 403 (maker-checker; the supervisor may prepare, A27).
6. Create the account and schedule through `CORE_PORT` and the disbursement through `DISBURSEMENT_PORT`, passing the same `EntityManager` so the simulated core writes inside the transaction.
7. Set the booking request approved, the application Booked, and append the history entry.

## ADR-004 rules

- R1 key required: 422 with a field error when the header is missing or blank.
- R2 replay returns the original result: step 2; backed by unique `(tenant_id, idempotency_key)` on `booking_requests`, `sim_loan_accounts` and `sim_disbursements`.
- R3 one booking per application: `booking_requests.application_id` is unique, plus the row lock and the Booked check; the simulated core also holds at most one loan account and one disbursement per application (unique `application_id`, second migration), and a key already used for another application is refused by the adapters.
- R4 a key reused for another application: 409 (step 3).
- R5 concurrent identical requests book once: the row lock; tested with ten simultaneous requests.
- R6 limitation: one database and a simulated core inside the transaction, so partial failures of a remote core are not exercised; S3 revisits this.
