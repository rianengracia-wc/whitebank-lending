## 1. Seed data

- [x] 1.1 Add `carlos` to `SEED_IDS` and `SEED_USERS` (role approver, "Carlos Mendoza") and `[SEED_IDS.carlos]: '100000.00'` to `RULESET_V2.authorityLimits` in `packages/base/src/seed-data.ts`; Rina's entry is unchanged.

## 2. Tests

- [x] 2.1 AC-S3B-03: update `packages/base/src/schema.spec.ts` so the v2 limits equal Rina 1,000,000.00 and Carlos 100,000.00; check that the sign-in and role tests that iterate `SEED_USERS` still pass.
- [x] 2.2 AC-S3B-01: in `approval-authority.acceptance.spec.ts`, Carlos on PHP 150,000.00 gets 403 naming PHP 100,000.00, status Escalated, a history entry with Carlos, the amount and the limit, and an `escalated` row in `approvals`; Rina approves the same amount. Add Carlos to the test token map if missing.
- [x] 2.3 AC-S3B-02: Carlos at PHP 100,000.00 is Approved and at PHP 100,000.01 is Escalated.
- [x] 2.4 AC-S3B-04: in `booking.acceptance.spec.ts`, a replay with the same key returns principal and tenor equal to the offered terms and creates nothing new.

## 3. Docs

- [x] 3.1 `docs/assumptions.md`: add the next A-number for Carlos (name, username, limit, existing databases need a reseed); `docs/STATUS.md`: one line for the change.
- [x] 3.2 Run the full test suite, lint and typecheck; put the three findings in the PR description.
- [x] 3.3 Fix the fingerprint claim by documentation: amend ADR-004 R4 (dated note), A11 and docs/architecture.md; no code, no migration.
