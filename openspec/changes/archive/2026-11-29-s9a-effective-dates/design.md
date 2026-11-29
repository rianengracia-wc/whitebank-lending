## Context

After S9a, `ruleset_versions.status` is draft, in_review, published or archived; approval archives the previous Published row and intake pins `status = 'published'`. A partial unique index allows one Published row per product. A trigger keeps a version that left Draft unchanged and undeletable (ADR-005 R2). The screen reads `GET /rulesets` and `GET /rulesets/{id}`; the change log has an API route and no screen.

## Goals / Non-Goals

**Goals:**
- Finish LND-DEC-003: an effective date on a published version, and the screen gaps.
- Keep the version data easy to read for the later test harness (S9b): every version states its effective date, whether it is in force, its base version and its values.
- F1, F2 and F6 unchanged; seeds publish no new rule set.

**Non-Goals:** the test harness (S9b), LND-PC-005 (deferred whole), editing knockouts or the scorecard (LND-DEC-001), removing a limit from a draft.

## Decisions

**D1. One column, two meanings.** `ruleset_versions.effective_from timestamptz` holds the requested date on a Draft or In review version (null means "when approved") and the actual date once Published. Approval writes the actual date; after that the trigger refuses to change it. Alternative, a separate `scheduled_for` column: rejected, two columns for one fact and a gap between them.

**D2. In force is derived, not stored.** Approval sets `status = 'published'` and `effective_from`; it archives nothing. The version in force at an instant is the Published row with the latest `effective_from` that is not after that instant. A version is Archived when a newer one is in force (derived in the read), or when its stored status is archived (seeded v1). Alternative, a scheduled status plus a job that flips it: rejected, a job to run, and an intake that would have to trust it.

**D3. Intake reads the version in force.** The lookup becomes `status = 'published' AND effective_from <= now() ORDER BY effective_from DESC LIMIT 1`, with the database clock, no write and no lock. The old partial unique index `ruleset_one_published` is replaced by a unique index on (tenant, product, effective_from) for Published rows, so two versions can never tie.

**D4. Ordering rule.** On approval the effective date is `max(requested, now)` (a requested date that has passed becomes now). It must be later than the latest approved version's date, else 409. So a version drafted before a scheduled one cannot jump the queue, and a version cannot take effect together with another. Drafts and rollbacks are based on the latest approved version (in force or scheduled), and the stale-base check compares against it.

**D5. Validation.** The pure validator in `packages/core` takes an optional `effectiveFrom` (an ISO date-time or null) and a clock; a date not strictly in the future is rejected on create and edit. The service reads the database clock once per request and passes it in.

**D6. Reads.** `RuleSetVersionDto` gains `effectiveFrom`, `inForce` and a derived `status`. `GET /rulesets/approvers` returns `{ id, name }` for users with role approver (new route, `manage_rulesets`, declared before `:id`). The diff compares against the latest approved version, which is the base the draft sits on.

**D7. Rollback.** The target must be Archived as derived: a superseded version or a stored-archived one. The version in force is 409 and a scheduled one is 409.

**D8. Screen.** The date field is a date-time input converted with pure functions in `lib/ruleset-model.ts`; a limit is added by choosing an approver by name from a `Select` of those not yet in the draft, then entering the amount; the form check is the same validator as the API's, given the approver ids and the clock. The change log is a collapsible list under the versions. Approver ids never appear: names come from the approvers read.

## Risks / Trade-offs
- `status = 'published'` is no longer unique: the one-Published test in `schema.spec.ts`, `createRuleSetVersion` in test-support and the seed set `effective_from`; the helper no longer archives the old row. The existing F2 tests that call it need no edit.
- Clock in tests: a test that schedules a version a couple of seconds ahead waits for it; the other tests use dates far ahead and never wait.
- A scheduled version cannot be cancelled; the checker rejects it before approval, or a later version replaces it.
- Worth adding later: cancelling a scheduled version, a harness that evaluates "the version in force at date X" (S9b).
