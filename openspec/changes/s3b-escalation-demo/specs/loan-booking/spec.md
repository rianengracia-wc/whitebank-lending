## ADDED Requirements

### Requirement: A replayed booking approval returns the stored loan with the offered terms
Repeating a booking approval with the same idempotency key for the same application SHALL return the stored loan, whose principal and tenor are the offered amount and tenor of the application, and SHALL create nothing new (LND-BKG-004, ADR-004 R4).

#### Scenario: AC-S3B-04 the replay carries the offered amount and tenor
- **GIVEN** an application approved at PHP 120,000.00 over 36 months and booked with key "k-1"
- **WHEN** Ella repeats the approval with key "k-1"
- **THEN** the answer equals the first one, its principal is PHP 120,000.00 and its tenor is 36 months, and no second account, schedule or disbursement exists
