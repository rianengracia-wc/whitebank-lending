## 1. Contracts (core, first; frozen before anything else)

- [x] 1.1 Add roles `credit_risk_manager` and `tenant_admin`, labels, and action `manage_rulesets` (both roles only) in `packages/core/src/shared/roles.ts`; update `roles.spec.ts` and every `Record<Role, ...>` and role switch the compiler flags (AC-S9A-16)
- [x] 1.2 Add DTOs: rule-set version (status, maker, checker, based-on, rejection reason, bands, limits), draft and edit bodies, diff rows, change-log entry
- [x] 1.3 Add the pure draft validator in `packages/core` (integer scores, approve >= refer, two-decimal money through `Money`, only the two groups allowed) with unit tests for AC-S9A-02
- [x] 1.4 Add the pure diff function (bands and limits against the published version) with a unit test for AC-S9A-04

## 2. Data

- [x] 2.1 Migration: add `status`, `drafted_by`, `approved_by`, `published_at`, `rejection_reason`, `based_on_version` to `ruleset_versions`; mark the newest existing row published and the rest archived; partial unique index on (tenant_id, product_id) where status = 'published'
- [x] 2.2 Migration: create append-only `ruleset_change_log`
- [x] 2.3 Update `RuleSetVersionEntity`, the entity list, and `schema.spec.ts`
- [x] 2.4 Seed: v1 Archived, v2 Published (with `published_at`), users Celia Ortiz (credit risk manager) and Leo Santiago (tenant administrator); update `test-support` set-up helpers

## 3. Backend

- [x] 3.1 Intake lookup: pin the Published version instead of the newest row (`applications.service.ts`); leave replay, approvals, referral and booking reads as they are (AC-S9A-10, 11, 12, 20)
- [x] 3.2 `rulesets` module in `packages/base`: create draft from Published with the next version number under a product-row lock, edit, submit, reject with reason (AC-S9A-01, 02, 03, 08)
- [x] 3.3 Approve and publish in one transaction: checker is not the maker (403), conditional update from In review (409), archive the old Published row, record checker and time (AC-S9A-05, 06, 07)
- [x] 3.4 Rollback to an earlier version as a new Draft; 404 for an unknown version, 409 for the Published one (AC-S9A-13, 15)
- [x] 3.5 Insert-only change log written in each transaction, plus its read route (AC-S9A-09)
- [x] 3.6 Controller with role guard `manage_rulesets` on the nine routes; wire the module into `apps/api`; update OpenAPI and the route-list assertion in `openapi.spec.ts` (AC-S9A-16)

## 4. Tests (one per scenario, named with the AC id; success, invalid input, unauthorized)

- [x] 4.1 AC-S9A-01, 02: draft creation, forbidden groups, invalid bands and limits, non-approver limit
- [x] 4.2 AC-S9A-03, 08: submit locks, only the maker submits, rejection with and without reason, the maker cannot reject their own version, draft is never pinned
- [x] 4.3 AC-S9A-05, 06, 07: publish and archive, self-approval 403, wrong state 409, concurrent approvals publish once
- [x] 4.4 AC-S9A-10, 11, 12, 20: new application on the new version, earlier application keeps its limit (Rina approval) and replays equal, archived version readable
- [x] 4.5 AC-S9A-13, 14, 15: rollback as draft, different checker, restored values for new applications, 404 and 409
- [x] 4.6 AC-S9A-04, 09: diff and note, change-log order, no update or delete statement in the module
- [x] 4.7 AC-S9A-16: 401 without a token, 403 for the six other roles on every rule-set route, 403 for the two new roles on case, queue, booking and approval routes; sign-in of Celia and Leo
- [x] 4.8 AC-S9A-19: adapt only the set-up of the existing tests that insert a rule set by SQL (`applications.spec.ts` and `intake.acceptance.spec.ts`, both AC-F1-10; the `createRuleSetVersion` helper now publishes, so the F2 tests need no edit); run F1, F2 and F6 unchanged
- [x] 4.9 AC-S9A-18: seeded demo flow test (v3 drafted, submitted, published; new application on v3; earlier application on v2)

## 5. Staff screen (after the API contract and OpenAPI are fixed)

- [x] 5.1 `lib/ruleset-model.ts`: badge text, allowed actions per role and status, diff rows, form checks, with unit tests (AC-S9A-17)
- [x] 5.2 `lib/resources.ts` and `lib/queries.ts` entries for the rule-set routes; nav entry for the two roles only
- [x] 5.3 `app/rulesets` page: list with badges, draft form (bands and limits), submit, publish, reject with reason, rollback, diff and the new-applications-only note; readable error messages
- [x] 5.4 Screen tests: role-fitting actions, API refusal message, no nav entry for other roles; layout check at phone and desktop widths

## 6. Docs

- [x] 6.1 `docs/assumptions.md`: A-S9a-1 to A-S9a-4
- [x] 6.2 `docs/ROADMAP.md`: LND-DEC-003 and LND-PC-005 to Partial with the cut list; `docs/STATUS.md` rows for S9a
- [x] 6.3 README of the new module; `docs/architecture.md` rule-set lifecycle paragraph
- [x] 6.4 AI evidence lines logged for this slice

## 7. Review fixes (rules audit)

- [x] 7.1 Publishing refuses a version drafted from a Published version that has since been replaced (409), with a scenario and a test (AC-S9A-07)
- [x] 7.2 A trigger keeps a version that left Draft unchanged and undeletable, with a schema test (AC-S9A-12, ADR-005)
- [x] 7.3 An empty set of authority limits is rejected, with a scenario and tests (AC-S9A-02)
