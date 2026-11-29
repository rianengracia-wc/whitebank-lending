## Why

S1 and S2 built the happy paths (Maria auto-approved, Joel referred and counter-offered). A bank also has to survive its own dependencies failing: a bureau that is down, a core that times out half way through a booking, a sanctions hit. Today a bureau or core error ends in a 500 and, in intake, can lose the application; there is no Booking failed status, no way to retry a booking safely, and no Compliance path for sanctions. This is Mechanics challenge area CH-6 (failure handling and tests) and slice S3 of `docs/PLAN.md`. The bureau-outage-to-referral case and the safe-retry booking test are the two items the Mechanics make mandatory.

Ticket: none (this project uses no ticket keys). Requirements: LND-BKG-005, LND-IH-003, LND-IH-009, LND-NFR-002, LND-NFR-003, LND-NFR-005, LND-CMP-005 (LND-IH-007, LND-IH-004, LND-DEC-006, LND-DEC-007, LND-BKG-004, LND-WF-011 and LND-CMP-011 are touched); acceptance criteria `docs/acceptance/s3-hardening.md` (AC-S3-01 to 33; Must: 01, 02, 03, 04, 10, 11, 12, 16, 21, 25, 26).

## What Changes

- **Bureau and KYC/AML failure routes to referral.** A bureau outage, timeout or malformed reply, after a bounded retry (A21), no longer fails the request: the application is Referred with the primary trigger "bureau unavailable", no score, and a decision record that marks the bureau as not consulted. A KYC/AML failure refers with "KYC/AML unavailable". Both reuse the S2 referral flow and the loan officer queue.
- **Application saved before any external check.** Intake persists the application and its Submitted history entry in its own transaction, then gathers external data and decides in a second one, so an outage or an unexpected error never loses the application (LND-NFR-005).
- **Simulator failure switches.** Each simulated port (bureau, KYC/AML, core) gets modes off, outage, timeout, malformed and, for the core, failure after commit, with an optional call count for transient failures. Only a new demo operator role can change them, through a dev-only endpoint that an environment flag enables (A23, ADR-002 R5).
- **Booking failure and safe retry.** A core failure during booking approval leaves the application in a new status Booking failed, listed in an exception queue for loan ops and the supervisor. Bounded automatic retries (A21) run first. Loan ops retries with the same stored idempotency key: it books once, and a failure after commit finds the existing account. Every failure and retry appends a history entry.
- **F6 Ramon Cruz sanctions decline.** Ramon (PHP 50,000) is seeded; the existing sanctions knockout declines him before any score. The case is then escalated to a new Compliance queue for a new read-only Compliance user (Diane Yu, A20) and is read-only for everyone; other roles see only the status and a borrower-safe reason that does not mention sanctions (A24).
- **Negative tests not covered by F1 and F2.** Money sent as a number or with too many decimals, a wrong-state action (409), an unknown applicant or application (404), an unknown switch name or mode, and the unauthorized cases for retry, the queue and the switches.
- **One conformance suite per port** (bureau, KYC/AML, core) run against its simulator, including outage, timeout and malformed modes.
- **Local timing assertions** for the API (p95 under 500 ms) and an automated decision (p95 under 60 s); no load test (A25).
- **Responsive UI** for the Booking failed queue, the retry action, the Compliance queue and the read-only case, checked at phone and desktop widths.
- **Redaction changes one S1 behavior.** A sanctions decline read by a non-Compliance role no longer shows KO_SANCTIONS or its rule results (credit-decisioning and case-history deltas); the one existing acceptance test that reads it as a loan officer is adapted.
- **No change to** the rule-set version (outage handling is a fixed system behavior, not a policy trigger, so no v3), the ports' method signatures, or the money rules. **BREAKING (internal)**: `DecisionInputs.bureau` becomes nullable, and the `ROLES` and status lists grow; every switch over them is updated in the contracts freeze.

## Capabilities

### New Capabilities
- `compliance-screening`: sanctions knockout escalation to the Compliance queue, the read-only case, what each role may see of it (LND-CMP-005, LND-CMP-011).
- `non-functional-requirements`: the application is persisted before external checks, and the local p95 timing assertions (LND-NFR-002, 003, 005).

### Modified Capabilities
- `external-ports`: failure switches and who may change them, timeout and bounded retry, malformed replies treated as unavailable, KYC/AML unavailable, one conformance suite per port, invalid switch input (AC-S3-05, 06, 07, 09, 24, 29, 30).
- `referral-routing`: bureau-unavailable and KYC/AML-unavailable triggers, outage referrals in the officer queue only (AC-S3-01, 08, 09).
- `credit-decisioning`: the outage decision record that marks the bureau as not consulted, the sanctions decline with borrower-safe text and its record (AC-S3-04, 16, 17, 20).
- `case-history`: outage, retry and booking failure entries (AC-S3-02, 05, 14).
- `loan-booking`: Booking failed status, exception queue, safe retry, automatic retry bound, maker-checker after failure, the invalid-key and wrong-state cases (AC-S3-10 to 15, 21 to 23, 26).
- `access-control`: the Compliance and demo operator roles and their visibility (AC-S3-18, 19, 21, 23, 24).
- `application-intake`: invalid money, unknown applicant, unknown application id (AC-S3-25, 28).
- `approval-authority`: acting on a case in the wrong state returns 409 (AC-S3-27).
- `staff-workspace`: Booking failed queue, retry action, Compliance queue and read-only case at phone and desktop widths (AC-S3-33).

## Impact

- `packages/contracts`: port error types and reply validators (contracts freeze).
- `packages/core/src/shared`: statuses (`Booking failed`), roles (`compliance`, `demo_operator`), actions, DTOs (queue rows, `readOnly`, switch state, `bureauConsulted`), nullable decision inputs, `DEMO_MODE` and retry settings in the app config.
- `packages/base`: new integration helper (timeout, bounded retry, validation), simulators (switches, malformed replies, Ramon persona, after-commit core mode), decisioning (unavailable inputs), applications (two-step intake), booking (failure, retry, queue), a compliance module, one migration in the block `1764001000000` to `1764001999999`, seeds (Diane Yu, the demo operator, Ramon Cruz).
- `apps/api`: 6 new routes (`GET /queues/booking-failed`, `POST /applications/:id/booking/retry`, `GET /queues/compliance`, `GET /applications/:id/compliance`, `GET` and `PUT /dev/simulators`), the exact route list test, `DEMO_MODE` wiring.
- `apps/backoffice`: Booking failed queue and retry, Compliance queue and read-only case, navigation for the two new roles, proxy allow-list entries.
- `docs/`: STATUS, architecture (state diagram: Booking failed returns straight to Booked), assumptions A40 to A45, ROADMAP notes. ADR-006 (failure handling and safe retry) is added; ADR-001 to 005 are unchanged (ADR-004 R5 and ADR-002 R3, R5 already describe this behavior).
- Parallel safety: this slice builds on merged S2 and shares no file with another running slice (`openspec/changes/slice-runner/design.md` section 4); its migration timestamps stay in `1764001000000` to `1764001999999`.
