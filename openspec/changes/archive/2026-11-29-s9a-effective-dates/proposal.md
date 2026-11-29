## Why

S9a (archived as `2026-11-29-s9a-ruleset-publish`) built rule-set versioning and maker-checker publishing, but LND-DEC-003 reads "Rule sets versioned and published under maker-checker, **with effective dates**" and the first cut left the effective dates out, together with three gaps on the screen (no change-log view, no way to add an approver limit, approvers shown as id fragments). A requirement is built completely or deferred whole, so this change finishes LND-DEC-003. LND-PC-005 (versioning of all configuration) is deferred as a whole requirement: the other configuration types have no editor in the MVP, so there is nothing to version yet.

Ticket: none (this project uses no ticket keys). Requirements: LND-DEC-003 (completed); LND-PC-006 and LND-NFR-011 are touched; LND-PC-005 is deferred (docs/deferrals.md). Acceptance criteria: `docs/acceptance/s9a-ruleset-publish.md` (AC-S9A-21 to 28, all Must).

## What Changes

- **Effective dates.** A draft may carry an effective date and time (in the future, or none). Approval publishes the version with that date: it is Published but not in force until then, and intake pins the version in force at the moment of submission. A date must come after the latest approved version's date (409 otherwise); a date that has passed by approval time becomes the approval time.
- **No archive at approval.** A version shows as Archived once a newer one is in force, so a scheduled version does not retire the current one early. "One version per product in force" replaces "one Published". Rollback targets only a version that is no longer in force and no longer scheduled.
- **Reads for the screen.** `GET /rulesets/approvers` returns the approvers by name. A version is read with its effective date and an in-force flag. The change log route already exists.
- **Screen.** Effective date shown and editable, in force or scheduled state, the change log, a limit added for an approver chosen by name, approvers named everywhere.
- **Deferral.** LND-PC-005 moves to the deferrals list as a whole requirement; its row in the roadmap changes from Partial to Deferred.
- **No change to** `decide`, the decision record, the replay endpoint, booking and approval flows, or the F1, F2 and F6 expectations. The seeds publish no new rule set, so Maria, Joel and Ramon decide as before. **BREAKING (internal)**: `ruleset_versions.status = 'published'` no longer means "the one in force", and the one-Published partial unique index becomes a unique effective date per product.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `ruleset-publishing`: version states with effective dates, approval without archiving, the diff base, effective-date requirement, the approvers and change-log reads (AC-S9A-21 to 27).
- `application-intake`: the version pinned is the one in force at that moment (AC-S9A-22).
- `access-control`: ten rule-set routes instead of nine (AC-S9A-27).
- `staff-workspace`: the screen shows the date and state, the change log, approver names and the add-a-limit control (AC-S9A-25, 26, 27, 28).

## Impact

- `packages/core`: DTOs (effective date, in force, approver), draft validator accepts `effectiveFrom`.
- `packages/base`: migration `1764003001000` (effective date column, constraint, index, trigger update), rule-set service, intake lookup, seed and test helper.
- `apps/api`: route list; `apps/backoffice`: screen, models, proxy allow-list entry check.
- `docs`: acceptance file, deferrals, ROADMAP, STATUS, assumptions, architecture. No change to AGENTS.md, `docs/adr` or `openspec/config.yaml`.
