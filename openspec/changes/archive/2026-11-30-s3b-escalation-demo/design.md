## Context

Escalation works (`approvals.service.ts`: an over-limit approval inserts an `escalated` approval row, sets Escalated and appends history in one transaction, then answers 403). A demo user cannot reach it, because the only seeded limit is Rina's PHP 1,000,000. Limits live in `RULESET_V2.authorityLimits` (user id to amount) and are pinned to each application (ADR-003 R3). `seed.ts` inserts every `SEED_USERS` row, so a new user needs seed data only.

## Goals / Non-Goals

**Goals:** a seeded approver who is escalated at PHP 150,000; tests for it; a replay test on offered terms; state the findings.
**Non-Goals:** a screen, a migration, a change to Rina or F1/F2, a higher-authority workflow, any edit to AGENTS.md, openspec/config.yaml or agent files, or to docs/adr beyond the ADR-004 R4 wording.

## Decisions

1. **Add Carlos to rule set v2, not a new version.** v2 is the one new applications pin, and the request says "the existing rule set". The seed inserts v2 with ON CONFLICT DO NOTHING, so a stored v2 is never edited: existing databases are unaffected and only a fresh seed carries the new limit. A v3 with both limits would change which version F1/F2 applications pin; rejected. An upsert of v2 would mutate a pinned version, against PRD P1; rejected.
2. **A new user, not a changed role.** `carlos`, role `approver`, id `1c000000-0000-4000-8000-000000000007`, same demo password. Name and username are an assumption, recorded as a new A-number in docs/assumptions.md.
3. **No assignment to an approver.** A recommendation is addressed to no one: every approver sees every Recommended case. "Recommended to them" means Carlos opens and approves the case. An assignee is out of scope.
4. **Tests.** The escalation test goes in the F2 approval-authority acceptance file (helpers `recommendedAt` and `approveCase(ctx, id, 'carlos')`; check that `ctx.tokens` holds Carlos). `schema.spec.ts` asserts the v2 limits with `toEqual` on Rina alone: that existing test is MODIFIED to include Carlos. The `describe.each(SEED_USERS)` sign-in tests pick Carlos up on their own.
5. **Replay test** goes next to the AC-F1-26 replay test in `booking.acceptance.spec.ts` and asserts `principal` and `tenorMonths` of the replay against the offered terms.

## Findings (reported, no code)

- **Who picks up an Escalated case: nobody.** Escalated has no outgoing transition, the approvals table holds one row per application, a second approval is 409, and no role has an Escalated queue (A12, A33, A39; listed as a known limit in the design notes). After Carlos's escalation the demo ends at the history entry; Rina cannot take the case over. The PRD scope accepts this (next finding).
- **AC-S3-26 is not the replay scenario.** In the spec it covers a missing key, a key reused for another application and a key over 200 characters; the acceptance doc words it "same key, different payload" and replay is AC-F1-26. The IDs are consistent; AC-S3B-04 adds the offered-terms assertion that AC-F1-26 lacked.
- **The payload fingerprint was never implemented.** `booking.service.ts` `approve` matches on key and application id; the approval has no body and the offered terms are frozen once approved, so a fingerprint would guard nothing. Resolved by documentation: ADR-004 R4 (amended), A11 and docs/architecture.md now describe what the code does. A fingerprint column was rejected: it needs a migration and catches no real case.
- **Escalated pick-up is deferred by the PRD scope.** docs/ROADMAP.md marks LND-WF-004 Partial (per-approver limit, escalation recorded; delegated and higher authority in S9). No change; A33 and A39 stay.

## Risks / Trade-offs

- [Existing databases keep the old v2] → documented; the demo uses a reseeded database, and AC-S3B-03 checks a fresh seed.
- [Briefing material] → `C:/Users/User/Desktop/work/whitecloak/project-challenge` was only listed, not read in depth; this change relies on the LND ids already summarized in docs/ and on the repo specs.
