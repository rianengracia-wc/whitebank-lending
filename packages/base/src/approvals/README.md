# Approvals and escalation

An approver's decision on a Recommended case (spec `approval-authority`; LND-WF-004, ADR-003 R2 and R3). Examples use the seeded data (`rina`, password `Demo#2026`, `$T` a token from `POST /auth/login`).

| Method and path | Who | Answer |
|---|---|---|
| `POST /applications/:id/approval` | approver | 200 `ApplicationDto` (Approved, with `offer`), or 403 when above her limit |
| `POST /applications/:id/decline` | approver | 200 `ApplicationDto` (Declined); body `{reasonCode, rationale}` |

```bash
curl -X POST localhost:3001/applications/$JOEL/approval -H "Authorization: Bearer $T"
curl -X POST localhost:3001/applications/$JOEL/decline -H "Authorization: Bearer $T" -H 'Content-Type: application/json' \
  -d '{"reasonCode":"OV_POLICY_EXCEPTION","rationale":"Outside the policy exception we can grant."}'
```

## Rules (one transaction, `SELECT ... FOR UPDATE` on the application)

1. Only an approver (guard and service): others 403, nothing changes.
2. The case must be Recommended, else 409 (Referred without a recommendation, Approved, Declined, Escalated).
3. Maker-checker: the approver must not be the recommendation's author, else 403.
4. Approve only: a `decline` recommendation cannot be approved (409). The amount is the counter-offer amount, or the requested amount for an `approve` recommendation.
5. The limit is `authorityLimits[approver.id]` of the rule set pinned to the application (ADR-003 R3; rule set v2 seeds Rina at PHP 1,000,000.00); a newer rule set never changes it. No entry: 403. The comparison is decimal (`Money`), at most the limit approves.
6. Within the limit: an `approvals` row (outcome `approved`, amount, limit, decision record id), status Approved, `offered_amount` and `offered_tenor_months` set from the recommendation (or the request), history `approve` with amount and limit.
7. Above the limit: the `approvals` row (outcome `escalated`), status Escalated and the history entry `escalate` (note: `amount`, `limit`) are committed first; then the answer is 403 problem+json whose `detail` names the amount and the limit, for example `... PHP 1,000,000.01 is above your approval limit of PHP 1,000,000.00 ...`. The refusal and the escalation are atomic. Escalated has no outgoing transition in this slice; a second approval is 409.
8. Decline: `reasonCode` from the override list and a `rationale` (422 naming the field otherwise). Row `declined`, status Declined, history `decline` whose note carries the borrower-safe text (the rule set's text for the code when it has one, else a generic sentence). The decision record is never modified.

The approval rows reference the decision record and are immutable (ADR-005 R3). Tests: `apps/api/src/approvals/approvals.spec.ts` (AC-F2-12 to AC-F2-17, AC-F2-21) and `apps/api/src/journey/f2-journey.spec.ts`.
