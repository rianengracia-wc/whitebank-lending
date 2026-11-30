## Why

The PRD makes configuration versioned, with draft, review, publish and rollback under maker-checker, and says in-flight applications keep the version they started on (P1, LND-DEC-003, LND-PC-005, LND-PC-006). Today there is one seeded rule set and no way to change it: v2 exists only so a test can prove pinning, and intake picks "the newest row by `createdAt`", which would make any inserted row live at once. This slice, S9a (the first cut of S9 in `docs/ROADMAP.md`), adds the publish workflow for the rule set, backend first.

Ticket: none (this project uses no ticket keys). Requirements: LND-DEC-003, LND-PC-005 (both Partial after this slice); LND-PC-006, LND-WF-005 and LND-NFR-011 are touched. Acceptance criteria: `docs/acceptance/s9a-ruleset-publish.md` (AC-S9A-01 to 20; Must: 01, 02, 03, 05, 06, 07, 09, 10, 11, 12, 13, 14, 16, 19, 20).

## What Changes

- **Version states.** A rule-set version is Draft, In review, Published or Archived. Only a Published version is used for new applications; exactly one version per product is Published at a time.
- **Maker-checker publish.** A credit risk manager or tenant administrator drafts and submits; the other of the two (any user other than the maker) approves and publishes. The service refuses a self-approval inside the transaction (403). The checker may reject with a reason, which returns the version to Draft.
- **What a draft may change.** Only the decision bands and the approver authority limits; every other part of the rule set is copied from the version the draft starts from. Invalid values are rejected before anything is stored.
- **Safeguards found in review.** Publishing a version drafted from a Published version that has since been replaced is refused (409), a database trigger keeps a version that left Draft unchanged and undeletable, an empty set of authority limits is refused, and the maker can neither approve nor reject their own version.
- **Rollback.** Rolling back to an earlier version creates a new Draft with that version's values, which then needs the same review and a different checker. Versions are never edited or deleted, so every decision record's version stays loadable and replayable.
- **Pinning.** Intake pins the newest Published version instead of the newest row. Existing versions (v1, v2) migrate to Published with their order kept, so F1, F2 and F6 behave as before.
- **Change log.** Draft, submit, reject, publish and rollback are recorded in an append-only table that the two rule-set roles can read.
- **Two new roles** (`credit_risk_manager`, `tenant_admin`) with two seeded users; both are denied on every case, booking and approval route.
- **Minimal staff screen** in the backoffice: version list with badges, create draft, edit the two field groups, submit, publish or reject, roll back, and a diff against the published version.
- **Cut** (listed in `docs/acceptance/s9a-ruleset-publish.md` and the design): effective dates, editing knockouts, scorecard, referral triggers or reason codes, other configuration types, export and import, test harness and shadow mode, a configurable maker-checker action list.
- **No change to** `decide`, the decision record shape, the replay endpoint, the booking and approval flows, money handling, or the F1, F2 and F6 expectations (only the set-up of the two AC-F1-10 tests that insert a rule set changes). **BREAKING (internal)**: the `ROLES` list grows, so every `Record<Role, …>` and role switch is updated, and the route-list test gains the new routes.

## Capabilities

### New Capabilities
- `ruleset-publishing`: the version states, draft, submit, reject, publish, rollback, diff, the change log, and what a published version means for new and in-flight applications (LND-DEC-003, LND-PC-005, LND-PC-006, LND-WF-005).

### Modified Capabilities
- `application-intake`: "the rule-set version in force" now means the newest Published version; a version that is only added or in review changes nothing (AC-S9A-03, 10).
- `access-control`: the credit risk manager and tenant administrator roles, who may use the rule-set routes, and that they have no case access (AC-S9A-16).
- `staff-workspace`: the rule-set versions screen at phone and desktop widths (AC-S9A-17).

## Impact

- `packages/core`: roles, actions, DTOs for versions, drafts and the change log.
- `packages/base`: migration (status, maker, checker, publish time on `ruleset_versions`; `ruleset_change_log`), a `rulesets` module, the intake lookup, seed users and a seeded v3 draft flow for the demo.
- `apps/api`: module wiring, route list, OpenAPI.
- `apps/backoffice`: one screen with its pure model in `lib/`, nav entry for the two roles.
- `docs`: STATUS, ROADMAP rows for LND-DEC-003 and LND-PC-005 (Partial), assumptions A-S9a-1 to 4. No change to AGENTS.md, `docs/adr` or `openspec/config.yaml`.
