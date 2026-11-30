## Context

S2 is merged on `develop`: referral, recommendation, approval, escalation, counter-offer booking and tenant theming work. What is observed today (read from the code, not assumed):

- `DecisionService.decide` runs inside the intake transaction and calls core, bureau and KYC/AML in turn; any port error propagates, the transaction rolls back and the application is lost behind a 500. There is no timeout, no retry and no validation of a port reply.
- The simulators (`packages/base/src/simulators`) have personas but no failure switches (ADR-002 R3 and A10 promised them). `SimulatedCore.createLoanAccount` already writes inside the caller's transaction through the opaque `context` and is idempotent on `(tenant, key)`; `sim_loan_accounts` has no foreign key to `applications`, only a unique `application_id`.
- `BookingService.approve` is one transaction: lock, replay check, maker-checker, core, disbursement, status Booked. A core error rolls everything back and leaves Pending booking approval, with no trace.
- The application statuses, roles and actions are TypeScript lists in `packages/core/src/shared`; queue routes live under `queues/` (`GET /queues/referral`, `GET /queues/approval`), and the backoffice reaches the API only through the allow-listed proxy.
- `KO_SANCTIONS` and its borrower text (generic, no mention of sanctions, A24) already exist in rule-set v1 and v2, and `TEST_PERSONAS.sanctionsHit` already declines. Ramon Cruz is not seeded, there is no Compliance role, and the history entry of a decline lists its reason codes in its note.

Specs relied on (`openspec/specs/`): `external-ports`, `referral-routing`, `credit-decisioning`, `loan-booking`, `case-history`, `access-control`, `application-intake`, `approval-authority`, `staff-workspace`, `api-errors`, `tenant-theming` (the screens use its tokens). Binding decisions: ADR-001 R3, ADR-002 R1 to R5, ADR-003 R1 to R4, ADR-004 R1 to R6, ADR-005 R1 to R5. Assumptions: A10, A11, A13, A17, A20 to A25 (and the new A40 to A45 below). Acceptance: `docs/acceptance/s3-hardening.md`. Parallel safety: `openspec/changes/slice-runner/design.md` section 4 (S3 builds on merged S2; migration block `1764001000000` to `1764001999999`; the main session owns shared files).

## Goals / Non-Goals

**Goals:**
- Bureau and KYC/AML failure never loses or 500s an application: it becomes a Referred case that reuses the S2 flow, with an honest decision record.
- A booking that fails at the core is visible, retryable by loan ops, and can never book twice, including when the core committed and the reply was lost.
- F6 Ramon: decline before any score, escalate to Compliance, read-only for everyone, no sanctions wording outside Compliance.
- Failures can be switched on in the running app for the demo, by one role, only in demo mode.
- The negative cases, conformance suites and timing assertions of AC-S3-21 to 32, and the two screens of AC-S3-33.

**Non-Goals:**
- A circuit breaker, a reconciliation report, an outbox or a background retry job (documented limits; LND-IH-003 and LND-BKG-005 stay Partial).
- A rule-set v3 or any editing of rules (outage handling is system behavior, D2).
- Load testing (A25), a switch UI, a sanctions list screen, a Compliance case workflow beyond viewing, MFA, a higher authority for Escalated approvals.
- Changing the port method signatures or the S1 and S2 behavior of any passing scenario.

## Decisions

### D1. Port failures are typed errors; a single helper adds the timeout, the bounded retry and the reply check
`packages/contracts` gains `PortUnavailableError` (`port`, `cause: 'outage' | 'timeout' | 'malformed'`, `attempts`, optional `raw`) and pure reply validators (`parseBureauResult`, `parseKycAmlResult`, `parseLoanAccountResult`) that throw `PortMalformedError` carrying the raw reply. `packages/base/src/integration` gets `IntegrationService.call(port, fn, validate)`: `Promise.race` against the per-call timeout, up to 3 attempts for outage and timeout with a pause of 200 ms then 400 ms, no retry for a malformed reply, then `PortUnavailableError` with the attempt count. Settings (`PORT_TIMEOUT_MS`=2000, `PORT_MAX_ATTEMPTS`=3, `PORT_BACKOFF_MS`=200) are read through the app config; tests set 50 ms and 0. Feature modules call ports only through it, so a real adapter gets the same behavior (ADR-002 R1).
Alternatives: a retry inside each adapter (rejected: a real adapter would have to copy it); a library such as cockatiel (rejected: a dependency for 30 lines).

### D2. Unavailable data is a fixed system outcome, not a rule-set trigger
`DecisionInputs.bureau` and `.kyc` become nullable (null means not consulted). The pure `decide` evaluates knockouts it has data for (age needs the customer; sanctions needs KYC; existing default and debt-to-income need the bureau); a rule without its data is returned with `evaluated: false` and counts as neither passed nor failed. Then:
1. A failed knockout declines (so Ramon with the bureau down is still declined KO_SANCTIONS, and age 19 still declines).
2. Bureau null: no score, grade or band; outcome refer; reason codes RF_BUREAU_UNAVAILABLE first, then RF_KYC_UNAVAILABLE if that is null too, then RF_AMOUNT_ABOVE_LIMIT if it applies. Thin file and grey zone are not evaluated.
3. KYC null with the bureau present: the score is computed and kept; an approve or refer band becomes refer with RF_KYC_UNAVAILABLE first; a decline band still declines.
The two reason codes and their staff and borrower texts are a constant catalogue in code (`SYSTEM_REASON_CODES`), not rule-set config, so no v3 is seeded, an application pinned to v1 or v2 behaves the same, and replay (ADR-005 R5) reproduces the outcome from the stored inputs. A decision record stores `inputs.bureau = null`; the staff DTO gets `inputs.bureauConsulted` and `kycConsulted` (false when null) so the UI says "not consulted" instead of showing an empty file.
Alternative: put the triggers in a v3 rule set (rejected: an outage is not policy; it would make an in-flight v1 application behave differently depending on its pin).

### D3. Intake saves first, decides second
`ApplicationsService.create` becomes two steps. Step 1 (one transaction): validation, duplicate check, application, consents, the Submitted history entry. Step 2: `DecisionService.gather` calls core, bureau and KYC/AML through D1 outside any transaction (a 6 s retry no longer holds a database connection), then `DecisionService.record` runs in a second transaction that locks the application row, checks it is still Submitted, stores the check results (the raw reply, also for an unavailable or malformed one, LND-IH-004), the decision record, the status, the history entries, and for a sanctions decline the Compliance escalation. If step 2 fails unexpectedly the application stays Submitted, the request answers 500 with no detail, and the duplicate-open check blocks a second submit; a sweeper for Submitted cases is not built (known limit). A core customer lookup failure is not an outage case (the core switch affects account creation only) and takes that same path.
Alternative: one transaction with a savepoint (rejected: still holds the connection during retries and an unexpected error loses the application, which AC-S3-03 forbids).

### D4. Failure switches are an in-memory store behind a demo-operator endpoint
`SimulatorSwitches` (injectable singleton in the simulators module) holds `{ bureau, kyc_aml, core }`, each `{ mode, remaining? }`. Modes: `off | outage | timeout | malformed` for all three and `failure_after_commit` for the core only; `times` makes a mode apply to that many calls and then fall back to off. Behavior: outage throws at once; timeout never answers (the helper's race ends it); malformed returns a reply that fails the validator (a string for the bureau, a body without `accountNumber` for the core, after the commit). `GET /dev/simulators` and `PUT /dev/simulators/{name}` take `{ mode, times? }`, are `@Roles('demo_operator')` and answer 403 when `DEMO_MODE` is not `true` (read from config at start; `.env.example` documents it, off by default, off in CI except in the test setup). Validation errors are field-level 422 with the state untouched. Every change writes one structured log line (name, mode, no personal data).
The state is per API process and resets on restart: enough for one database instance (A11) and a demo; tests reset it in `beforeEach`.
Alternatives: a switches table (rejected: persistence across restarts is not needed and a second instance would still not share timing); header-driven failure per request (rejected: the demo and the video need the failure while the UI is used).

### D5. The demo operator is a role, not a flag on a user
`demo_operator` is added to `ROLES` with one seeded user (username `demo`, "Demo Operator"), the only role allowed on `/dev/simulators` and on nothing else (A40). The backoffice shows it a one-line page; it does not get a switch screen (not required, API and tests suffice). ADR-003 R1 holds: the route needs a token and a role.

### D6. Booking failure keeps the transaction and records the failure in it
`BookingService.approve` keeps its single transaction (ADR-004 R3). The core call goes through D1 with the bounded attempts. A `PortUnavailableError` from the core does not throw out of the transaction: it records, still inside it, one history entry per failed attempt (actor, attempt number, cause, key reference), sets the booking request to `failed` with `attempts`, `last_failure_reason` and `last_attempt_at`, sets the application to Booking failed, commits, and then the service answers 503 problem+json ("The core did not confirm the booking. The application is Booking failed and is in the exception queue."). The approval (`approved_by`, `approved_at`) and the `idempotency_key` are written at the first attempt and kept. Booking failed is an open status (A13): the duplicate check still blocks a new application.
Failure after commit: the simulated core in that mode writes the account and schedule on its own connection (committed at once, not through `context`), then fails. This is the only way the simulator can model "the core has it, I lost the reply" while the lending transaction rolls its own rows back; it is safe because `sim_loan_accounts` has no foreign key to the locked application row. The retry's `createLoanAccount` finds the row through `ON CONFLICT (tenant, key) DO NOTHING` and returns it with `created: false`. The disbursement is created in the lending transaction on the retry, so there is still one of each. A real core would need the same property from its own idempotency (ADR-004 R5).
Alternative: take the core call out of the transaction (rejected: contradicts ADR-004 R3 and needs an outbox).

### D7. Retry is a separate route that reuses the stored key and the stored approval
`POST /applications/{id}/booking/retry`, `@Roles('loan_ops')`: lock the application, require status Booking failed (else 409, nothing written), take the key from the booking request (an `Idempotency-Key` header, if sent, must equal it, else 409), run the same bounded core attempts, and on success write the account result, the disbursement, status Booked and a history entry; on failure update `attempts` and the failure fields, append the entries and answer 503 again. Attempt numbers are cumulative per booking request (the third automatic attempt is 3, the first manual one is 4). The checker approval already exists, so no second approval (A22); the preparer and approver ids are never touched (AC-S3-22). `booking/approve` on a Booking failed application answers 409. The supervisor is not allowed to retry (A41; AC-S3-21 lists "loan officer, approver and Compliance" as refused, and the PRD role for the exception queue is loan ops).
State machine change: Booking failed goes straight to Booked on a successful retry; it never returns to Pending booking approval. `docs/architecture.md` section 2 is corrected in the docs task.
Manual retries are not limited (a person decides); each runs at most 3 attempts.

### D8. The exception queue
`GET /queues/booking-failed` (`@Roles('loan_ops','loan_ops_supervisor')`), oldest failure first, row: application id, applicant, amount, tenor, `lastFailedAt`, `attempts`, `lastFailureReason` (words, not an error class), `idempotencyKeyRef`. It follows the S2 queue shape (`QueueRowDto` extended; the queue builder in `ReferralService` is reused for the common columns).

### D9. Compliance escalation is a table and a flag, not a status
The status stays Declined (AC-S3-16; the status list A17 gains only Booking failed). Migration `1764001000000_hardening` creates `compliance_escalations (id, tenant_id, application_id UNIQUE, decision_id, reason_code, detail jsonb, created_at)` with the same no-update rule as `case_history`, and adds to `booking_requests`: `attempts int`, `last_failure_reason text`, `last_attempt_at timestamptz`. `ApplicationDto.readOnly` is true when an escalation row exists. `ComplianceService` owns the queue (`GET /queues/compliance`, role `compliance`), the detail (`GET /applications/{id}/compliance`, role `compliance`: knockout, staff text, the stored KYC/AML check result with its raw reply, escalation time, label simulated) and `assertWritable(application)`, which throws 409 "This case is under Compliance review and is read-only." The recommendation, approval and booking services call it first (one line each, added by the main session after the module is merged, because those folders belong to other agents). The Declined status already stops every action with 409; the explicit check gives the clear message and covers a future status change.

### D10. What a non-Compliance role sees of an escalated case
One pure function `redactForRole(role, caseView)` in `packages/core/src/shared` is applied by the applications service to the decision DTO (the read and the replay route, both open to every role), the history entries and the application DTO of an escalated case when the caller is not Compliance: the decision shows outcome decline, the generic borrower text as the only reason (code "DECLINED"), no rule results, no factor points and no `kycCleared`; history entries keep time, actor, action text and status change and drop `note`; the escalation entry's action reads "Reviewed" for those roles. The stored record and history are unchanged (ADR-005 R2). Loan officers still see every application (A28): they see Ramon's as Declined, read-only. A test asserts no response body for those roles contains `KO_SANCTIONS` or `sanction` (AC-S3-19).
Alternative: hide the case from other roles (rejected: AC-S3-19 says they see the status and the safe reason).

### D11. Conformance suites are functions over a port factory
`packages/base/src/simulators/conformance/{bureau,kyc-aml,core}.conformance.ts` each export `runXConformance(factory)` where `factory()` returns the port and, optionally, `{ setMode(mode, times?) }`; the suite uses only the port contract and the contract validators, so a real adapter would pass its own factory. A spec file per simulator calls it. Located in `packages/base` rather than `packages/contracts` so the contracts package keeps no test dependency and no jest types in its build (trade-off: a real adapter package must import from base; revisit when one exists).

### D12. Timing assertions
`apps/api/src/acceptance/s3/timing.spec.ts` makes 40 calls per main endpoint (and 30 submits for AC-S3-32) through supertest on the test database, sorts the durations, asserts p95 under the limit and prints the numbers. Limits are the PRD ones; they are far above what an idle local database gives, so the test is not flaky; no warm-up tuning. It is a unit-of-evidence for A25, not a load test, and the design notes say so.

### D13. UI
Two screens and one action, shaped in task 7.0 with the S2 layout-check contract before any build: `/booking-failed` (cards under 640 px, table above; reuses the queue pattern of `ReferralQueue`) with the case page showing a Booking failed panel (reason, attempts, key reference) and a Retry booking button with a confirm dialog (loan ops only; hidden for the supervisor, denied by the API anyway, ADR-003 R4); `/compliance` queue and a read-only case page (banner, sanctions detail for Compliance, generic reason for others, no actions). Data goes through `lib/resources.ts`, `lib/queries.ts` and pure functions in `lib/` (booking-failed model, compliance model, wording of the failure reason); no `fetch` in components. The proxy allow-list gets exactly four entries; `/dev/simulators` is not proxied. Roles `compliance` and `demo_operator` get a navigation entry and a home in `lib/nav.ts`.

### D14. Test layout
Acceptance tests live in `apps/api/src/acceptance/s3/` like `acceptance/f2/`, named with the AC id, written by the `test-engineer` agent from the criteria and the frozen contracts, never from the implementation. The switches are set through the real endpoint (as the demo operator, with `DEMO_MODE` on in the test app options), so the endpoint is exercised by every failure test. Unit tests sit beside the code (`decide`, helper, validators, redaction, queue model).

The existing acceptance test `apps/api/src/acceptance/decisioning.acceptance.spec.ts` (the sanctions persona read as a loan officer, expecting KO_SANCTIONS) conflicts by design: it is adapted to read the decision as Compliance, and the spec deltas to `credit-decisioning` and `case-history` say so. This is the only S1 or S2 test that changes.

## Risks / Trade-offs

- [The core retry loop holds the booking transaction and an application row lock for up to about 6.6 s per approval, longer than the S1 call] → the lock is on one application only; timeouts are configurable; documented as a known limit (ADR-004 R6, no outbox).
- [`failure_after_commit` writes through a second connection; if a foreign key to `applications` were added later it would block on the locked row] → noted in the simulator README and covered by the AC-S3-12 test, which would hang and fail.
- [Intake in two steps can leave a Submitted application if step 2 crashes] → AC-S3-03 wants the application kept; the case is visible to officers and blocks duplicates; no sweeper (known limit, listed for S11).
- [The per-call timeout does not cancel the work: a core call that is slow but alive keeps writing on the booking transaction while the retry reads, so a retry could see a partial schedule (seen in tests with a 50 ms timeout; the test timeout is now 500 ms)] → the default timeout is 2 s, far above a healthy simulated booking; a real core adapter must be idempotent and atomic on its side (ADR-004 R5); listed under known limits.
- [In-memory switches reset on restart and differ per API instance] → documented; one instance (A11); tests reset them.
- [Redaction by role is easy to forget on a new read route] → one function and one test that greps every response of the escalated case for the forbidden words, per role.
- [Making `DecisionInputs.bureau` nullable touches the pure decision code and every consumer] → the contracts freeze does it first with the existing `decide` tests as the guard; an old decision record (never null) replays unchanged.
- [Timing tests could fail on a slow CI machine] → limits are 10x what is measured locally; if flaky, mark the test Should-droppable (AC-S3-31, 32 are Should).
- [A41 (supervisor cannot retry) is my reading of AC-S3-21] → listed under Open Questions; changing it is a one-line role list and one scenario.

## Migration Plan

One migration, `packages/base/src/migrations/1764001000000_hardening.ts` (within the block `1764001000000` to `1764001999999`): create `compliance_escalations`, add the three `booking_requests` columns (nullable or defaulted, so existing rows are valid), add the immutability rule for the new table. `down` drops them, and the schema revert test (S2 pattern) applies and reverts every migration. Seeds (idempotent): Diane Yu (`diane`, compliance), Demo Operator (`demo`, demo_operator), Ramon Cruz as applicant and simulated customer with the sanctions persona; the production-seed guard stays. Rollback: revert the migration; no existing data is rewritten. No new environment variable is required in production (`DEMO_MODE` defaults to off).

## Assumptions added (to `docs/assumptions.md`)

- A40: the demo operator is a seeded role `demo_operator` (user `demo`) with access to `/dev/simulators` only, and `DEMO_MODE=true` is the environment flag of A23.
- A41: only loan ops retries a Booking failed application; the supervisor reads the queue but cannot retry (AC-S3-21).
- A42: bureau and KYC/AML unavailability is a fixed system outcome with two code-owned reason codes, RF_BUREAU_UNAVAILABLE and RF_KYC_UNAVAILABLE; no rule-set v3.
- A43: the retry bound of A21 means 3 attempts in all (the first plus two retries), pauses of 200 ms and 400 ms, timeout 2 s; a malformed reply is not retried; a manual booking retry runs up to 3 attempts again and is not limited in number.
- A44: Compliance escalation is a flag with its own table, not an application status; the status of Ramon's case stays Declined and non-Compliance roles see it redacted (D10).
- A45: Booking failed returns directly to Booked on a successful retry, never to Pending booking approval.

## Worth adding (not built)

A circuit breaker, a background reconciliation job and report (LND-BKG-005 rest, S10), an outbox, a sweeper for Submitted cases, a switch screen for the demo operator, a Compliance case workflow (notes, release, report), re-screening before disbursement, masked raw-response viewer, persisted switches.

## Open Questions

1. Can the supervisor also retry (A41)? Recommended default: no, per AC-S3-21. Answer by the product owner; a one-line change either way.
2. Should the demo operator be a role (A40, recommended) or only an environment-guarded endpoint open to any signed-in user? ADR-003 R1 and AC-S3-24 point to the role.
3. Does the PRD want Compliance to be able to see Ramon's case in the general applications list or only the Compliance queue? The spec lists it in both, but only the escalated case (AC-S3-19).
