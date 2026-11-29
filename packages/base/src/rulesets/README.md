# rulesets

Draft, review, publish and rollback of the rule set under maker-checker (LND-DEC-003, LND-PC-005, S9a).

- A draft changes only the bands and the approver authority limits; everything else is copied from the Published version.
- The maker submits; a different credit risk manager or tenant administrator approves (publishes) or rejects with a reason.
- Publishing archives the previous Published version. Intake pins the Published version; applications keep theirs.
- Rollback creates a new Draft with an earlier version's values; it needs the same review.
- Every step is appended to `ruleset_change_log` (insert-only).
- Not built: effective dates, other configuration types, a test harness. See `docs/acceptance/s9a-ruleset-publish.md`.
