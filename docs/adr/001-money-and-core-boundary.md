# ADR-001: Money handling and the core banking boundary

Status: Accepted (2026-11-27)

## Context
WhiteBank core owns the loan account of record (PRD P2). Quotes shown to borrowers must match what gets booked.

## Decision
- R1: All monetary values use decimal.js (or integer minor units); floats are never used for money.
- R2: Repayment schedules, accruals and balances are obtained from the core calculation API, never computed in lending code. In the MVP the core is simulated: schedules are computed only inside the simulated core adapter behind the packages/contracts port. (Amended 2026-11-28.)
- R3: Booking and disbursement calls carry an idempotency key; retries never create duplicates.

## Consequences
Quotes always match booked figures; every quote needs a core round-trip and a simulated core adapter for tests.
