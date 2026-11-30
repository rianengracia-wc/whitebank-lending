# Applications and decisions

Intake, case visibility, the decision on submit, replay and history. Specs: `application-intake`, `credit-decisioning`, `case-history`, and the visibility requirement of `access-control`. Money is always a decimal string.

All examples use the seeded data (`pnpm --filter @whitebank/api seed`; users `paolo`, `rina`, `marco`, `ella`, password `Demo#2026`). `$T` is a token from `POST /auth/login`.

| Method and path | Who | Answer |
|---|---|---|
| `GET /applicants`, `GET /products` | loan officer | the seeded applicants and products (ids for the form) |
| `POST /applications` | loan officer | 201 with the decided `ApplicationDto` |
| `GET /applications` | any signed-in role | list, filtered by visibility; optional `limit`, `offset` and `status`, `X-Total-Count` always (S14a) |
| `GET /applications/:id` | any, by visibility | `ApplicationDto` |
| `GET /applications/:id/history` | any, by visibility | `HistoryEntryDto[]`, oldest first |
| `GET /applications/:id/decision` | any, by visibility | the stored `DecisionDto`, with an `inputs` summary (applicant, age, income, bureau, `kycCleared`) |
| `GET /queues/referral` | loan officer | Referred cases, oldest first (primary trigger, amount, tenor, `referredAt`); optional `limit`, `offset`, `X-Total-Count` always (S14a) |
| `GET /queues/approval` | approver | cases with a recommendation (Recommended, Escalated, Approved), newest first (optional `limit`, `offset`, `X-Total-Count` always), with `override` and `headroom` |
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

One predicate, `ApplicationsService.canSee(user, application)` (design D7, supersedes assumption A28): the loan officer sees every application; the approver sees only applications that have a recommendation; loan ops and the supervisor see only `Offer accepted`, `Pending booking approval` and `Booked`. The list is filtered and opening any other case (detail, history, decision, replay) is 403; an unknown id is 404. Write actions are not filtered by this rule. The case also carries `referral` (primary trigger, triggers, `referredAt`), `recommendation`, `approval`, `offer` and, for the approver only, her `authorityLimit` from the pinned rule set.

## Referral triggers and rule set v2

Rule set v2 (new applications pin the newest set) adds `referral.triggers` and `authorityLimits` (Rina: PHP 1,000,000.00). After the knockouts and the score, `decide` lists every trigger that applies in this order: `RF_THIN_FILE` (bureau file is thin), `RF_AMOUNT_ABOVE_LIMIT` (amount above PHP 150,000.00), `RF_GREY_ZONE` (score 600 to 699). Any trigger refers; the first is the primary trigger. A knockout or a score under 600 still declines. A config without `referral` (v1) behaves as before, so v1 decisions replay unchanged. An auto-approved application is offered exactly the requested amount and tenor (`offer`).

Joel Reyes (applicant `1d000000-0000-4000-8000-000000000002`, thin file, PHP 200,000.00 over 36 months) scores 612, grade C, and is `Referred` with `RF_THIN_FILE, RF_AMOUNT_ABOVE_LIMIT, RF_GREY_ZONE` (tested in `apps/api/src/referral/referral.spec.ts`):

```bash
curl -X POST localhost:3001/applications -H "Authorization: Bearer $T" -H 'Content-Type: application/json' -d '{
  "applicantId": "1d000000-0000-4000-8000-000000000002",
  "productId":   "1a000000-0000-4000-8000-000000000001",
  "amount": "200000.00", "tenorMonths": 36,
  "consents": ["credit_check", "data_processing", "terms"]
}'
curl localhost:3001/queues/referral -H "Authorization: Bearer $T"   # as paolo: Joel's row, primaryTrigger RF_THIN_FILE
```

The approval queue row carries `override: true`, the recommender's name, the reason code and `headroom` (her limit minus the recommended amount, an exact decimal string, `null` without a limit).

## Decision and replay

`DecisionService.decide(manager, application, ruleSetVersion)` reads the customer (core port), bureau and KYC/AML (ports), stores both as `check_results` with their raw responses, runs `decide` under the application's pinned rule set, inserts one `decision_records` row, sets the status and appends a system history entry (labelled simulated), all on the caller's transaction. S2 can reuse it and `toDecisionDto`.

```bash
curl localhost:3001/applications/$ID/decision -H "Authorization: Bearer $T"
curl -X POST localhost:3001/applications/$ID/decision/replay -H "Authorization: Bearer $T"   # { ..., "matchesStored": true }
```

Replay uses the stored inputs and the stored rule set version, not the latest. A knockout decline has no score, before and after replay.
