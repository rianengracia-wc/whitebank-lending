## Why

Escalation (AC-F2-13) is proven only by tests that build a rule-set version on the fly. A reviewer who signs in with the seeded users can never see a 403 and an Escalated case, because Rina's limit (PHP 1,000,000) is above every amount in the demo flows. One seeded approver with a low limit makes the escalation demonstrable with the real seed.

## What Changes

- Seed one more user, role `approver`, with an authority limit of PHP 100,000.00 in the existing rule set v2 (`authorityLimits`). Rina's limit and the F1/F2 flows are untouched.
- A PHP 150,000.00 case that this approver tries to approve is refused with 403 and becomes Escalated, with the history entry naming the approver, amount and limit (existing behavior, now reachable from the seed).
- Add a test that a replayed booking approval returns the stored loan with the offered amount and tenor.
- Report three findings (Escalated has no pick-up, AC-S3-26 vs replay wording, no payload fingerprint); the fingerprint claim in ADR-004 R4, A11 and architecture.md is corrected by documentation (see design.md).
- Seed data and tests only: no new screen, no migration, no change to `AGENTS.md`, `openspec/config.yaml` or agent files. The only `docs/adr` edit is the ADR-004 R4 wording, with the owner's approval.

PRD: LND-WF-004 (authority limit, escalation), LND-WF-011 (history), LND-BKG-004 (idempotent booking). No ticket key (AGENTS.md says none in this project).

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `approval-authority`: adds the seeded low-limit approver and the demonstrable escalation (ADDED requirement; no existing requirement changes).
- `loan-booking`: adds that a replay returns the stored loan with the offered terms (ADDED requirement).

## Impact

- `packages/base/src/seed-data.ts` (SEED_IDS, SEED_USERS, RULESET_V2.authorityLimits); `seed.ts` needs no change (it loops SEED_USERS).
- Tests: `packages/base/src/schema.spec.ts` (asserts v2 limits exactly; updated), `apps/api/src/acceptance/f2/approval-authority.acceptance.spec.ts` (new escalation test), `apps/api/src/acceptance/booking.acceptance.spec.ts` (replay terms).
- Docs in the same PR: `docs/assumptions.md` (new user, A-number), `docs/STATUS.md`.
- Existing databases keep their stored v2 (the seed uses ON CONFLICT DO NOTHING): the new limit and user appear after a reseed of a fresh database. Not a migration.
