## 1. Contracts (core)

- [x] 1.1 `RuleSetVersionDto`: add `effectiveFrom`, `inForce`; add `ApproverDto`; derived status documented (AC-S9A-24)
- [x] 1.2 Draft validator: accept optional `effectiveFrom` (ISO date-time or null), reject non-future and non-date values, take a clock; unit tests (AC-S9A-21)

## 2. Data

- [x] 2.1 Migration `1764003001000`: `effective_from` column, backfill from `published_at` or `created_at`, a check that a Published row has one, replace `ruleset_one_published` by a unique (tenant, product, effective_from) for Published rows, extend the trigger to refuse a change of `effective_from` once Published or Archived
- [x] 2.2 Entity, seed (v1 Archived, v2 Published with a date) and `createRuleSetVersion` helper (no archiving; sets the date); `schema.spec.ts` for the new index and trigger (AC-S9A-22)

## 3. Backend

- [x] 3.1 Intake: pin the version in force (`effective_from <= now()`, latest first) (AC-S9A-22)
- [x] 3.2 Service: database clock; create and edit take `effectiveFrom`; drafts and the stale-base check use the latest approved version (AC-S9A-21, 23)
- [x] 3.3 Approve: effective date is the requested one or the approval time, must follow the latest approved date (409), no archiving (AC-S9A-22, 23)
- [x] 3.4 Reads: derived status, `inForce`, `effectiveFrom`; diff against the latest approved version; rollback refuses the version in force and a scheduled one (AC-S9A-24)
- [x] 3.5 `GET /rulesets/approvers` with the role guard; wire into the route list and OpenAPI test (AC-S9A-27)

## 4. Tests (one per scenario, named with the AC id)

- [x] 4.1 AC-S9A-21: set, clear, invalid and past dates on create and edit
- [x] 4.2 AC-S9A-22: scheduled version not pinned before its date and pinned after; Archived only after; nothing archived at approval
- [x] 4.3 AC-S9A-23: ordering 409, passed date becomes approval time
- [x] 4.4 AC-S9A-24: list shows date, in force and scheduled; rollback 409 for in force and scheduled
- [x] 4.5 AC-S9A-26, 27: change log order; approvers by name; 401 and 403 on the approvers route
- [x] 4.6 Existing S9a tests adapted to the derived states; F1, F2 and F6 untouched and green (AC-S9A-19)

## 5. Screen

- [x] 5.1 `lib/ruleset-model.ts`: effective date text and state, date-time field conversion and check, names for limits and diff rows, addable approvers, change-log line; unit tests (AC-S9A-25, 27, 28)
- [x] 5.2 `lib/resources.ts` and `lib/queries.ts`: approvers and change log
- [x] 5.3 Screen: date and state on each version, date field, change log, add-a-limit control, approver names everywhere
- [x] 5.4 Screen tests for AC-S9A-25 to 28; proxy test for `rulesets/approvers`; layout check at phone and desktop widths

## 6. Docs

- [x] 6.1 Deferrals: LND-PC-005 deferred whole; ROADMAP and STATUS; PLAN row for S9a
- [x] 6.2 Assumptions A-S9a-3 rewritten, A-S9a-5 added; architecture paragraph; AI evidence lines
