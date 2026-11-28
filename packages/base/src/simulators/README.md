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
