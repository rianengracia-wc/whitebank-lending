## Context

Merged S9a (`ruleset-publishing`) and S9b (test-run panel on the same screen) are the base. Verified by reading: `RuleSetsService.rollback` calls `insertDraft(..., editable(target.config))` with no validation, so v1 (no `authorityLimits`) gives `{}`; `submit` and `approve` check status and maker only; the guard trigger (migrations `1764003000000`, `1764003001000`) checks only config, version, product and, after publish, `effective_from`; nothing in the code writes `status = 'archived'` (it is derived in `dtos`), so the allowed `published to archived` step is for direct SQL and the seed only. Intake and the service read the database clock (`clock_timestamp()`), so a JS fake clock cannot reach them.

Existing tests this touches: `acceptance/s9a/ruleset-publish.acceptance.spec.ts` (AC-S9A-12 test sets up by SQL; rollback tests), `ruleset-effective-dates.acceptance.spec.ts` (AC-22, AC-23 sleeps), `packages/base/src/schema.spec.ts` (guard), `apps/backoffice/lib/ruleset-model.test.ts`, `rulesets-screens.test.tsx`, `rulesets-test-run-screens.test.tsx` (S9b panel; must stay green). F1, F2, F6 suites are not edited.

## Goals / Non-Goals

**Goals:** the eight items in the proposal, each with a test written first and seen failing.
**Non-Goals:** new routes, changes to `decide`, the decision record, replay, the S9b panel; editing knockouts or scorecards; a real clock service for intake.

## Decisions

**D1 validate on every step forward.** A private `assertValid(m, row)` in the service runs `validateDraftChanges({bands, authorityLimits}, base, approverIds, now)` on the row's config (no `effectiveFrom`, so the date rules are not involved) and throws `ValidationFailedException` (422). Called in `rollback` on the target's values before the insert, and in `submit` and `approve` on the row. Alternative (validate only at rollback) rejected: a row can also become invalid when an approver is removed, and the audit asks for all three. Cost: three calls inside transactions that already hold the product lock.

**D2 database guard.** New migration `1764013000000_ruleset_guard_transitions.ts` replaces the function: allowed status changes are draft to in_review, in_review to draft or published, published to archived (no change is always allowed); `drafted_by`, `approved_by` and `published_at` raise when `OLD.x IS NOT NULL AND NEW.x IS DISTINCT FROM OLD.x`. All earlier checks are kept. `down` restores the `1764003001000` function. Existing rows need no data change. Risk: a test or seed that sets status by SQL against the new machine (found by the schema and acceptance suites; fixed in the test set-up, not by weakening the guard). The migration range starts at 1764013…; no other migration in this change.

**D3 copy.** `CONFIRMATIONS.approve.description` becomes: "It becomes the Published version. With no date it takes effect now and the current one is replaced; with a date it takes effect then and the current one stays in force until that moment. Applications already in flight keep their version." Acceptance AC-S9A-05 and the spec scenario are reworded as in the delta.

**D4 tenant zone.** `toLocalInput(iso, timeZone)` formats the instant with `Intl.DateTimeFormat` parts in the tenant zone; `fromLocalInput(value, timeZone)` reads the wall-clock value in that zone (guess the instant as UTC, take the zone's offset at that instant, correct once; a second correction handles a change of offset at the edge). `formFromVersion`, `formToBody` and `checkForm` take the zone; the screen passes `useTenant().timeZone`; the label reads "Takes effect (date and time in Asia/Manila, optional)". Alternative: keep browser time and show its zone: rejected, because every other date on the screen uses the tenant zone. No library.

**D5 no real sleeps (item 5).** The services read the database clock, so the tests move stored time instead of waiting. A helper `testing.shiftRulesetDates(ds, version, ms)` in `packages/base/src/test-support` runs in one transaction: `ALTER TABLE ruleset_versions DISABLE TRIGGER ruleset_versions_guard`, updates `effective_from` and `published_at` of that version, enables the trigger again. AC-S9A-22: approve v3 with a date one hour ahead, check v2 in force, shift v3 two hours back, check v3 in force and new applications pinned to v3. AC-S9A-23 passed date: set the In review row's `effective_from` to the past by plain SQL (allowed in review), approve, expect the approval time. The helper is test-only; production code gains no clock hook. Alternative (inject a clock token into service and intake) rejected: it touches the intake path of F1, F2 and F6 for a test convenience.

**D6 missing tests** are listed in tasks 6.x. AC-S9A-18 asserts the pinned application's decision values (band or outcome, authority limit) under v3, not only the `ruleSetVersion` string. Concurrency: two parallel `POST /rulesets` return distinct versions; this relies on the existing product-row lock, so a failing test would show a real defect, and the fix would be in `createDraft`.

**D7 edit with a passed date.** In `edit`, if the body's `effectiveFrom` equals the stored instant, it is removed from the body before `validateDraftChanges` (an unchanged date is not a new request). `checkForm` gets the stored date through the version it already receives and does the same, so the screen does not block Save. A changed date is still checked as future. On approval the passed date becomes the approval time (existing behavior).

**D8 accessibility.** In `rulesets-screen.tsx`: limit errors use `id={`${detail.id}-limit-${id}-err`}` and `aria-describedby`; a ref focuses the new limit input after "Add a limit" (effect on the added id); `approverName` returns `null` while approvers are loading and the screen then shows "Approver limit (loading name)" for each row, so no two rows read the same bare "Approver"; the fallback "Approver" stays only for an id the loaded list lacks; the Details button gets `aria-controls` pointing at the detail region id (reusing `Disclosure` was rejected: the row's header holds more than a summary); `open` becomes a set of ids and a collapsed detail stays mounted with `hidden`, so edits survive toggling and opening another version. The S9b `TestRunPanel` is mounted inside the same detail, so it keeps its state across toggles too; its tests must pass unchanged.

## Risks / Trade-offs

- [Guard blocks a legit transition used by a seed or test] → run the schema and S9a suites after the migration; fix set-up only.
- [Hidden-but-mounted details cost a fetch per opened row] → they are fetched on first open only (the query runs when `open` has been true once).
- [Time zone conversion across a DST change] → the test covers a zone with and without DST (Asia/Manila, America/New_York) and the skipped hour.
- [Re-validation rejects a version already In review in a live database] → such a row could not have been approved safely anyway; the answer is 422 with the reason and the maker can fix the draft by rejection and edit.

## Migration Plan

`pnpm` migration runs on boot like the others. Rollback by `down`, which restores the earlier guard. Own database `whitebank_test_s9a_fixes`; one test command at a time; the heavy lock `C:/wbc/.heavy.lock` is taken only for the browser steps.

## Open Questions

None blocking. Assumption A-S9a-fix-1: no code writes `archived`, so the `published to archived` step stays allowed but unused.
