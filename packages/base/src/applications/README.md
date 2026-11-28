# Applications and decisions

Intake, case visibility, the decision on submit, replay and history. Specs: `application-intake`, `credit-decisioning`, `case-history`, and the visibility requirement of `access-control`. Money is always a decimal string.

All examples use the seeded data (`pnpm --filter @whitebank/api seed`; users `paolo`, `rina`, `marco`, `ella`, password `Demo#2026`). `$T` is a token from `POST /auth/login`.

| Method and path | Who | Answer |
|---|---|---|
| `GET /applicants`, `GET /products` | loan officer | the seeded applicants and products (ids for the form) |
| `POST /applications` | loan officer | 201 with the decided `ApplicationDto` |
| `GET /applications` | any signed-in role | list, filtered by visibility |
| `GET /applications/:id` | any, by visibility | `ApplicationDto` |
| `GET /applications/:id/history` | any, by visibility | `HistoryEntryDto[]`, oldest first |
| `GET /applications/:id/decision` | any, by visibility | the stored `DecisionDto` |
| `POST /applications/:id/decision/replay` | any, by visibility | recomputed result plus `matchesStored`; writes nothing |

There is no PUT, PATCH or DELETE on any decision or history resource (ADR-005); those methods answer a problem+json 404.

## Create an application

```bash
curl -X POST localhost:3001/applications -H "Authorization: Bearer $T" -H 'Content-Type: application/json' -d '{
  "applicantId": "1d000000-0000-4000-8000-000000000001",
  "productId":   "1a000000-0000-4000-8000-000000000001",
  "amount": "150000.00", "tenorMonths": 24,
  "consents": ["credit_check", "data_processing", "terms"]
}'
```

One transaction: validate, pin the product's latest rule set version, save the application (Submitted), the three consents (timestamp, terms version of the rule set, channel `staff`) and the history entry `Submitted`, then decide. The answer carries the decided status (Maria: `Auto-approved`, score 742, grade A).

Errors: 422 with `errors: [{field, message}]` for an amount or tenor outside the product limits (`amount`, `tenorMonths`), an amount that is not a decimal string with at most two decimals, a missing field, or a missing consent (`consents`, one entry per missing type); 409 for a second open (not Declined or Booked) application for the same applicant and product; 403 for any role but loan officer. Applicant details come from the core port; extra body fields such as an income are ignored.

## Visibility

Loan officer and approver see every application. Loan ops and the supervisor see only `Offer accepted`, `Pending booking approval` and `Booked`: the list is filtered and opening any other case (detail, history, decision) is 403. Write actions are not filtered by this rule.

## Decision and replay

`DecisionService.decide(manager, application, ruleSetVersion)` reads the customer (core port), bureau and KYC/AML (ports), stores both as `check_results` with their raw responses, runs `decide` under the application's pinned rule set, inserts one `decision_records` row, sets the status and appends a system history entry (labelled simulated), all on the caller's transaction. S2 can reuse it and `toDecisionDto`.

```bash
curl localhost:3001/applications/$ID/decision -H "Authorization: Bearer $T"
curl -X POST localhost:3001/applications/$ID/decision/replay -H "Authorization: Bearer $T"   # { ..., "matchesStored": true }
```

Replay uses the stored inputs and the stored rule set version, not the latest. A knockout decline has no score, before and after replay.
