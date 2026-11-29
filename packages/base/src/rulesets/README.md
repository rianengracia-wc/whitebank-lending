# rulesets

Draft, review, publish and rollback of the rule set under maker-checker (LND-DEC-003, LND-PC-005, S9a).

- A draft changes only the bands and the approver authority limits; everything else is copied from the Published version.
- The maker submits; a different credit risk manager or tenant administrator approves (publishes) or rejects with a reason.
- Publishing archives the previous Published version. Intake pins the Published version; applications keep theirs.
- Rollback creates a new Draft with an earlier version's values; it needs the same review.
- Every step is appended to `ruleset_change_log` (insert-only).
- Not built: other configuration types. See `docs/acceptance/s9a-ruleset-publish.md`.

## Test harness (LND-DEC-004, S9b)

`POST /rulesets/:id/test-run` re-decides every stored decision input with the version under test and with the live version, and compares both with the stored decision. It reads inside one read-only transaction, calls no external port and writes nothing except one `test_run` row in the change log (the summary as its note). The past applications and inputs are simulated data. A record whose inputs cannot be evaluated comes back as `not_run`, never as an error. The comparison types and helpers are in `packages/core/src/shared/rulesets.ts`.
