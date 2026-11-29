# Recommendations

A loan officer's recommendation on a Referred case (specs `case-recommendation`, `counter-offer`; LND-WF-006). Money is a decimal string. Examples use the seeded data (users `paolo`, `rina`, password `Demo#2026`; `$T` is a token from `POST /auth/login`; Joel's Referred application from `applications/README.md`).

| Method and path | Who | Answer |
|---|---|---|
| `POST /applications/:id/recommendation` | loan officer | 201 `RecommendationDto`; the case becomes Recommended |
| `GET /applications/:id/recommendation` | any role the case is visible to | the recommendation, or an empty body when there is none |
| `GET /override-reasons` | loan officer | the seeded reason codes (`code`, `label`) |

```bash
curl -X POST localhost:3001/applications/$JOEL/recommendation -H "Authorization: Bearer $T" -H 'Content-Type: application/json' -d '{
  "decision": "counter_offer", "amount": "120000.00", "tenorMonths": 36,
  "reasonCode": "OV_MITIGATING_FACTORS", "rationale": "Stable employment and a clean repayment record."
}'
```

Rules, all in one transaction with a row lock on the application:

- Only a loan officer (guard and service); the case must be Referred, else 409; one recommendation per application (unique row), else 409.
- `decision` is `approve`, `decline` or `counter_offer`. A counter-offer carries `amount` and `tenorMonths`, checked against the product row (min and max amount, min and max tenor): 422 with `errors: [{field: 'amount' | 'tenorMonths', message}]`. A JSON number for the amount is 422.
- `reasonCode` must exist in `override_reason_codes` (422, field `reasonCode`); the rationale is 10 to 2000 characters (DTO).
- The row references the application's decision record (`decision_record_id`) and never changes it (ADR-005 R3). It is immutable (database trigger).
- The history gets `recommend` (Referred to Recommended) with decision, terms, reason code and rationale in the note.

Tests: `apps/api/src/recommendations/recommendations.spec.ts` (AC-F2-08 to AC-F2-11).
