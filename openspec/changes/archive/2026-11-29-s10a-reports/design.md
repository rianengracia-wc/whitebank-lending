## Context

Observed in the code, not assumed:

- Tables that already hold everything needed: `applications` (status, product, created_at), `decision_records` (outcome, reason codes, created_at), `case_history` (from/to status, actor, action, created_at), `recommendations` (override reason), `compliance_escalations`. No migration is needed.
- There is no channel column (only the staff console creates applications), no team model, no draft state, and the only SLA is the referral target of one business day, informational (A35).
- Roles and actions are lists in `packages/core/src/shared/roles.ts`; the API checks them with `@Roles(...)`. Reason codes are the rule-set codes plus the code-owned `SYSTEM_REASON_CODES` (A42).
- `decide` is pure and takes `DecisionInputs`; `kyc` is null when not consulted. `redactForRole` hides KO_SANCTIONS and the knockout results from every role but Compliance on an escalated case.
- Personas are test personas with deterministic KYC/AML answers; Maria, Joel and Ramon are fixed.

Specs relied on: `credit-decisioning`, `referral-routing`, `external-ports`, `access-control`, `compliance-screening`, `case-history`, `staff-workspace`.

## Goals / Non-Goals

**Goals:**
- Three correct, read-only reports over existing data for the supervisor.
- A related-party applicant is always looked at by a person, through the existing referral flow.
- F1, F2 and F6 decide exactly as before.

**Non-Goals:** everything under "Cut" in `docs/acceptance/s10a-reports.md`: channel, team, other SLA targets, exports, charts, caching, an insider register, a special approval workflow, a configurable trigger.

## Decisions

### D1. Reports are computed on request with SQL aggregates, no stored read model
One service method per report runs grouped queries over the existing tables and returns plain DTOs. Counts are integers; durations are whole seconds (no money appears in the reports, so no decimal.js). Alternative: a materialized reporting table or a cache (rejected: no volume to justify it, and a stored copy could drift from the case history; the limit is noted as a `shortcut:` comment).

### D2. "Reached a stage" comes from case history, not from the current status
The funnel counts distinct applications with a history entry whose `to_status` is in the stage set (approved = Auto-approved or Approved), not applications whose status is that now, because a booked application is no longer "Approved". "Submitted" counts the Submitted entry and equals "started" (no drafts). The date range filters on the Submitted entry's time. Grouped by the application's product.

### D3. Turnaround uses pairs of history entries; SLA is the referral stage only
Stages: Referred to Recommended, Recommended to Approved (or Declined or Escalated), Offer accepted to Booked. Each is the time between the first entry into the start status and the first entry into the end status for the same application; an application that has not reached the end is excluded from turnaround. Per user is the actor of the ending entry. Median and maximum come from SQL (`percentile_cont`). The referral SLA counts a referral within target when it ended in 24 hours or less (A35, weekends not modelled) and counts still-open referrals older than 24 hours as breached; the boundary is tested at 24 h and 24 h + 1 s. Alternative: business-day arithmetic (rejected: A35 and LND-PLT-005 deferred).

### D4. Decision mix reads the decision record and the recommendation
Outcome counts are over `decision_records.outcome`; reason codes are counted from its `reasonCodes` JSON. An override is a case with a recommendation (every recommendation is made on a referral and carries an override reason, AC-F2-10), counted once per application. An escalated sanctions decline is counted under one generic bucket labelled "Declined (restricted)", found through `compliance_escalations`, so KO_SANCTIONS never appears (AC-RPT-08, A44). This applies the same meaning as `redactForRole` rather than a second rule.

### D5. One action, supervisor only, GET only
`view_reports` is added to `ROLE_ACTIONS` for `loan_ops_supervisor` only, and each route has `@Roles('loan_ops_supervisor')`. Only `@Get` handlers exist, so other methods are refused by the framework; a test asserts nothing changes. ADR-003 holds: the UI hides, the API enforces.

### D6. Related party is a code-owned system trigger, like the unavailable codes
`KycAmlResult` gets an optional `relatedParty` (a non-boolean value is malformed, so treated as unavailable). `DecisionInputs.kyc` carries it. In `decide`, after the knockouts and with a score at or above the refer threshold, `RF_RELATED_PARTY` is added to the reason codes ahead of thin file; any reason code makes the outcome Referred, so an approve-band score still refers. When the bureau is unavailable the code is listed after the unavailable codes (KYC/AML is consulted, so the flag is known). Below the decline threshold the case still declines with SC_LOW_SCORE (AC-CMP-02, as for thin file in AC-F2-02). The code has staff text and borrower-safe text that mentions no relationship and no rule. Replay reproduces it because the flag is stored in the decision inputs. Alternative: a rule-set v3 trigger (rejected for the A42 reason: an in-flight application would behave by its pin, and F1 and F2 outputs would be at risk). Trade-off: LND-DEC-006 says configurable; this trigger is not, so LND-CMP-006 and LND-DEC-006 stay Partial.

### D7. The Reports screen is a pure model plus one page
`lib/reports-model.ts` shapes the three DTOs for display (labels, percentages, empty states); the page uses `lib/queries.ts` only, no fetch in components (AGENTS.md). One date range for all three; a table per report.

## Risks / Trade-offs

- Aggregates over history are fine for demo volume; at scale they need an index on `case_history(to_status, created_at)` and a read model (`shortcut:` comment, not built).
- Known limits of the turnaround query: a referral that ends Declined or Escalated without a Recommended entry counts as still open past target, and only the first end entry per application is used (no re-referral flow exists today); the history scans are tenant-wide and need `case_history(tenant_id, to_status, created_at)` at volume.
- "Per user" turnaround shows staff names in a report; it is visible to the supervisor only, who already sees history.
- The related-party flag comes from a simulated KYC/AML port, not a real register (ADR-002).

## Assumptions (to add to docs/assumptions.md as A47 onward)

- A47: Reports are for the loan ops supervisor only; the PRD names no report role. The report totals are aggregates over every stage and are exempt from the per-application visibility rule of A28 (the supervisor otherwise sees cases from Offer accepted on); no per-application row is returned. Product-owner confirmation pending.
- A48: "Started" equals "submitted" and the only channel is the staff console, so the funnel has no channel split.
- A49: The referral SLA of A35 is the only SLA; other stages report turnaround only.
- A50: The related-party flag comes from the simulated KYC/AML port; the trigger is code-owned (no rule-set v3), and related-party applicants still go through the normal authority limits. Product-owner confirmation pending.

## Existing tests affected

`packages/base/src/decisioning/rules/decide.spec.ts` and `decide.unavailable.spec.ts` (the reason-code catalogue and trigger order gain an entry; existing cases pass unchanged), the KYC/AML conformance and validator specs (new optional field), `apps/backoffice/lib/nav.test.ts` (a supervisor entry). The F1, F2 and F6 acceptance suites must pass without edits.

## Worth adding later

Indexes and a read model, business-day SLA, exports, an insider register with ownership links, a configurable trigger in a rule-set v3, reports for LND-RPT-004 to 007.
