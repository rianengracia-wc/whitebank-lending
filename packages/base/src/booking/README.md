# Booking

Offer acceptance, booking preparation and approval (spec `loan-booking`, ADR-004). `BookingService` is exported for reuse (S3).

## Flow

| Step | Route | Role | From status | To status |
|---|---|---|---|---|
| Accept offer (simulated e-signature) | `POST /applications/:id/accept-offer` | loan officer | Auto-approved or Approved | Offer accepted |
| Prepare booking | `POST /applications/:id/booking` | loan ops | Offer accepted | Pending booking approval |
| Approve booking | `POST /applications/:id/booking/approve` (`Idempotency-Key` header) | supervisor | Pending booking approval | Booked |
| Read the loan | `GET /applications/:id/loan` | roles that may see the case | n/a | n/a |

Write routes answer 409 by state (the state decides, never visibility); the loan read answers 403 to loan ops before Offer accepted and 404 until the loan exists. Every write runs in one transaction and appends a history entry in it.

## Approval, in order (one transaction)

1. Lock the application row (`SELECT ... FOR UPDATE`). Concurrent requests for the same application wait here.
2. Already approved with the same key: return the stored loan (replay, nothing created).
3. Booked with a different key, or the key belongs to another application: 409.
4. Status must be Pending booking approval, else 409.
5. The approver must not be the preparer, else 403 (maker-checker; only loan ops prepares, A-S15A-1, so this is a backstop).
6. Create the account and schedule through `CORE_PORT` and the disbursement through `DISBURSEMENT_PORT`, passing the same `EntityManager` so the simulated core writes inside the transaction.
7. Set the booking request approved, the application Booked, and append the history entry.

## ADR-004 rules

- R1 key required: 422 with a field error when the header is missing or blank.
- R2 replay returns the original result: step 2; backed by unique `(tenant_id, idempotency_key)` on `booking_requests`, `sim_loan_accounts` and `sim_disbursements`.
- R3 one booking per application: `booking_requests.application_id` is unique, plus the row lock and the Booked check; the simulated core also holds at most one loan account and one disbursement per application (unique `application_id`, second migration), and a key already used for another application is refused by the adapters.
- R4 a key reused for another application: 409 (step 3).
- R5 concurrent identical requests book once: the row lock; tested with ten simultaneous requests.
- R6 limitation: one database and a simulated core inside the transaction, so partial failures of a remote core are not exercised; S3 revisits this.

## The offer (S2)

Acceptance accepts Auto-approved and Approved cases only (409 for Referred, Recommended, Escalated, Declined) and returns the application with `offer` beside the request. Prepare, approve and the core call read `offered_amount` and `offered_tenor_months`, never the request: Joel asks PHP 200,000.00 over 36 months, the approver approves the counter-offer, and the loan is 120000.00 over 36 months. The approver's limit and the escalation (403 above the limit, case Escalated, so it never reaches booking) are in `approvals/README.md`. Tests: `apps/api/src/approvals/offer-booking.spec.ts` (AC-F2-18 to AC-F2-20) and `apps/api/src/journey/f2-journey.spec.ts`.

```bash
curl -X POST localhost:3001/applications/$JOEL/accept-offer -H "Authorization: Bearer $PAOLO"   # after Rina approved
curl -X POST localhost:3001/applications/$JOEL/booking -H "Authorization: Bearer $MARCO"
curl -X POST localhost:3001/applications/$JOEL/booking/approve -H "Authorization: Bearer $ELLA" -H 'Idempotency-Key: joel-1'   # principal 120000.00, 36 rows
```

## Core failure and retry (S3, spec `loan-booking`, design D6)

`approve` calls the core through `IntegrationService.call('core', ...)`: a timeout per call, up to the configured attempts (3), a reply check. If the core never confirms (`PortUnavailableError`) the service does not throw out of the transaction. Inside it, it writes one history entry per failed attempt (`Booking attempt failed`, note `{attempt, cause, outcome, idempotencyKey}`), sets the booking request to `failed` (`approved_by`, `approved_at`, `idempotency_key`, `attempts`, `last_failure_reason`, `last_attempt_at`), sets the application to Booking failed and appends a `Booking failed` entry. It commits, then answers 503 problem+json. Nothing is disbursed. Attempt numbers are cumulative per booking request.

| Step | Route | Role | From | To |
|---|---|---|---|---|
| Retry | `POST /applications/:id/booking/retry` (optional `Idempotency-Key`, must equal the stored key) | loan ops | Booking failed | Booked (503 again keeps Booking failed) |
| Exception queue | `GET /queues/booking-failed` | loan ops, supervisor | n/a | oldest last attempt first; optional `limit`, `offset`, `X-Total-Count` always (S14a) |

The retry reuses the stored key, so a core that committed the account before failing (failure after commit) returns the same account (`created: false`) and only the disbursement is new. Retry on any other status is 409 with nothing written; `approve` on a Booking failed application is 409; the preparer and approver ids are never touched. Simultaneous retries serialize on the row lock: one 200, the rest 409.

```bash
curl -X PUT localhost:3001/dev/simulators/core -H "Authorization: Bearer $DEMO" -H 'Content-Type: application/json' -d '{"mode":"timeout"}'
curl -X POST localhost:3001/applications/$ID/booking/approve -H "Authorization: Bearer $ELLA" -H 'Idempotency-Key: k-1'   # 503, Booking failed
curl -X PUT localhost:3001/dev/simulators/core -H "Authorization: Bearer $DEMO" -H 'Content-Type: application/json' -d '{"mode":"off"}'
curl -X POST localhost:3001/applications/$ID/booking/retry -H "Authorization: Bearer $MARCO"   # 200, Booked
```

Known limit: the core call holds the booking transaction and the application row lock for up to the bounded attempts. Tests: `apps/api/src/booking/booking-failure.spec.ts` (AC-S3-10 to 15, 21 to 23, 26).
