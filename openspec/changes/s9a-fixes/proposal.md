## Why

An audit and a spec review of the merged S9a rule-set publish found defects that are real in the code, not only in the tests: a rollback to v1 produces a Draft with no approver limits that can be submitted, approved and published, after which every approval answers 403 "no approval authority limit"; the database guard lets a version go back from Published to Draft and then edit its config; and the screen says the opposite of what the system does for a scheduled version. Fixing them before the 30 Nov cutoff keeps the S9a/S9b flow safe to demo.

Ticket: none (this project uses no ticket keys). Requirements: LND-DEC-003, LND-PC-005, LND-PC-006, LND-NFR-011 (touched, no new requirement); the audit is in the scope text of this change. Acceptance: `docs/acceptance/s9a-ruleset-publish.md` (AC-S9A-29 to 33 added; AC-S9A-05, 12, 13, 20, 21, 22, 23 reworded or given the missing tests).

## What Changes

Each item was checked against the code before it was listed (read: `packages/base/src/rulesets/rulesets.service.ts`, migrations `1764003000000` and `1764003001000`, `apps/backoffice/lib/ruleset-model.ts`, `components/rulesets-screen.tsx`, `acceptance/s9a/ruleset-effective-dates.acceptance.spec.ts`).

**Must**
1. **Validate on every step forward.** `rollback` copies the target's authority limits without validating them (v1 has none). It now validates bands and limits like a draft (422, nothing created), and `submit` and `approve` validate again against the current approvers (422, nothing changes).
2. **Guard the status machine in the database.** `ruleset_versions_guard` allows only draft to in_review, in_review to draft or published, published to archived, and freezes `drafted_by`, `approved_by` and `published_at` once set. New migration `1764013000000`.
3. **Say what happens.** The approve dialog says the current version is archived; with an effective date it stays in force until then. Copy in `lib/ruleset-model.ts`, AC-S9A-05 wording in the acceptance file and in the spec.

**Should**
4. **Tenant time zone in the date field.** The `datetime-local` field converts with the tenant zone (as the text does) and its label names the zone.
5. **No real sleeps.** AC-S9A-22 and AC-S9A-23 stop sleeping 3.5 s and 1.5 s; they move stored dates instead (design D5).
6. **Missing tests:** an unpublished version is never read by decide or replay (AC-S9A-20); equal date boundary (AC-S9A-23); a draft with no date takes effect when approved (AC-S9A-21); the application decided under v3 uses the v3 values, not only the version string (AC-S9A-18); a non-maker PUT of a draft is 403; concurrent draft creation gets distinct version numbers.
7. **A draft whose requested date has passed can be edited** without clearing the date; the unchanged date is kept and becomes "approval time" on approval.
8. **Accessibility on the rule-set screen:** limit input errors get an id and `aria-describedby`; focus moves to a newly added limit input; the Approver fallback label does not repeat while approvers load; the version Details toggle has `aria-controls`; opening another version no longer drops unsaved edits.

Then the gates the process requires: UI critique, layout check at five widths, and a real-API walkthrough as the maker Celia and the checker Leo.

**Left out:** nothing is dropped, so `docs/deferrals.md` gets no entry.
**Does not change:** `decide`, the decision record, the replay route, the F1, F2 and F6 suites, the S9b test-run panel and route. Not **BREAKING**: only data that was wrongly accepted is now refused.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `ruleset-publishing`: approve wording and re-validation (AC-S9A-05, 29); the database guard (AC-S9A-12, 30); rollback and submit validation (AC-S9A-13, 29); editing a draft whose date has passed, the equal-date boundary and the date field's time zone (AC-S9A-21, 23, 31, 32); screen accessibility (AC-S9A-33, added requirement).

## Impact

- `packages/base`: `rulesets.service.ts` (validate in rollback, submit, approve; edit keeps an unchanged date), migration `1764013000000_ruleset_guard_transitions.ts`, `test-support` (a helper that moves stored dates for time-dependent tests).
- `packages/core`: none expected (`validateDraftChanges` is reused).
- `apps/backoffice`: `lib/ruleset-model.ts` (copy, tenant-zone conversion, checkForm), `components/rulesets-screen.tsx` (a11y, state kept across versions).
- `apps/api`: acceptance specs in `acceptance/s9a/`. No route is added or changed, so no route canary is needed; a migration is added, so the schema canary runs.
- `docs`: acceptance file, STATUS note. No change to AGENTS.md, `docs/adr`, `openspec/config.yaml`, agents or skills.
