# Simulators

Deterministic, labelled (`simulated: true`) adapters for the four ports in `@whitebank/contracts` (ADR-002):
`BUREAU_PORT`, `KYC_AML_PORT`, `CORE_PORT` and `DISBURSEMENT_PORT`, provided and exported by `SimulatorsModule`.
The module needs a TypeORM `DataSource` in scope (the core and disbursement adapters write the `sim_*` tables).

- **Personas** (`personas.ts`): bureau and KYC answers are keyed by customer id. Maria (`SEED_IDS.mariaCustomer`)
  is seeded; test personas (age 19, age 66, existing default, debt-to-income 50%, sanctions hit, refer band,
  score 700, S2 Joel thin file) have fixed ids and `insertTestPersonas(db)` adds their `sim_customers` rows in
  tests. An unknown customer id gets a `none` bureau file and a clean KYC result; `getCustomer` returns null.
- **Schedule** (`schedule.ts`): `buildSchedule(principal, annualRate, tenorMonths)` follows assumption A5
  (monthly rate = annual / 12, half-up rounding, last instalment absorbs the residual).
- **Idempotency**: `createLoanAccount` and `disburse` are unique on (tenant, idempotency key) and on application id (one account and one disbursement per application); a key used for another application is refused; a repeat returns the
  original with `created: false`. Pass the caller's `EntityManager` as `context` to write inside its transaction.

## Failure switches (ADR-002 R3, design D4)

`SimulatorSwitches` holds one switch per simulated port (`bureau`, `kyc_aml`, `core`), in memory: per API process, reset on restart.
Each adapter takes the switch once per call (`switches.take(name)`).

| Mode | Effect |
|---|---|
| `off` | the persona behavior, unchanged |
| `outage` | the call throws at once |
| `timeout` | the call never answers (an unref'd timer, so the process can exit) |
| `malformed` | a reply that fails the contract validator (a string for the bureau and KYC/AML, a body without `accountNumber` for the core) |
| `failure_after_commit` | core only: the account and schedule are written and committed, then the call throws |

An optional `times` makes a mode apply to that many calls and then clear itself. `getCustomer` is never affected.
Only the demo operator changes a switch, and only when `DEMO_MODE` is on (otherwise 403):

```bash
curl -X PUT localhost:3000/dev/simulators/bureau -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"mode":"outage","times":2}'
curl localhost:3000/dev/simulators -H "Authorization: Bearer $TOKEN"
```

## Calling a port: `IntegrationService.call`

Feature modules call a port only through `IntegrationService.call(port, fn, validate?, onAttemptFailed?)`: a timeout per call,
up to `maxAttempts` attempts for an outage or a timeout with a pause of `backoffMs` then twice that, no retry for a malformed
reply, and a `PortUnavailableError(port, cause, attempts, raw)` at the end. Settings: `PORT_TIMEOUT_MS`, `PORT_MAX_ATTEMPTS`,
`PORT_BACKOFF_MS` (defaults 2000 ms, 3, 200 ms; tests use 50 ms, 3, 0).

## Failure after commit

The core writes the account and schedule on its own connection (`this.dataSource`), not on the caller's transaction, so the
write commits at once and survives a rollback of the caller; then it throws. A retry with the same key finds the account
(`created: false`). Condition: the `sim_*` rows must have no foreign key to the caller's rows (applications, and so on),
otherwise the separate connection would wait on an uncommitted parent row.

## Conformance suites

`conformance/{bureau,kyc-aml,core}.conformance.ts` export `runBureauConformance(factory)`, `runKycAmlConformance(factory)` and
`runCoreConformance(factory)`. The factory returns `{ port, customerId, setMode?, sanctionedCustomerId?, teardown? }`; without
`setMode` the failure checks are skipped, so a real adapter can run the same suite. `conformance.spec.ts` runs them against the
simulators and shows that broken fakes fail them.
