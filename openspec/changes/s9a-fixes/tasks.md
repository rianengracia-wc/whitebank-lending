## 1. Failing tests first (Must)

- [x] 1.1 AC-S9A-29: acceptance test, roll back to v1 answers 422 and creates nothing; a Draft with empty limits inserted by SQL answers 422 at submit; an In review one with empty limits answers 422 at approve; rollback to v2 still works. See it fail.
- [x] 1.2 AC-S9A-30 and AC-S9A-12: schema test with direct SQL: published to draft refused, then config edit refused; draft to published refused; archived to anything refused; in_review to draft and published and published to archived accepted; `approved_by`, `drafted_by`, `published_at` cannot change once set. See it fail.
- [x] 1.3 AC-S9A-05: model test that the approve copy does not say the current version is archived and mentions a date; acceptance scenario for a scheduled approval (v2 stays in force, not Archived).

## 2. Backend

- [x] 2.1 `rulesets.service.ts`: `assertValid` used in `rollback`, `submit` and `approve` (design D1).
- [x] 2.2 Migration `1764013000000_ruleset_guard_transitions.ts` with `down` (design D2); register where migrations are listed; run on `whitebank_test_s9a_fixes`.
- [x] 2.3 `edit` keeps an unchanged stored date (design D7); test AC-S9A-31 first: edit bands of a draft whose date passed, same date sent back, saved.
- [x] 2.4 `testing.shiftRulesetDates` in `packages/base/src/test-support` (design D5).

## 3. Console

- [x] 3.1 `lib/ruleset-model.ts`: approve copy (AC-S9A-05); tenant-zone `toLocalInput` and `fromLocalInput`, zone passed through `formFromVersion`, `formToBody`, `checkForm`; `checkForm` ignores an unchanged passed date; tests in `ruleset-model.test.ts` for AC-S9A-32 (Asia/Manila and a DST zone, browser zone differing) and AC-S9A-31, written first.
- [x] 3.2 `rulesets-screen.tsx`: zone in the date label; limit error ids and `aria-describedby`; focus on a new limit input; approver label while loading; `aria-controls` on Details; several versions open and detail kept mounted (design D8); tests in `rulesets-screens.test.tsx` for AC-S9A-33, written first. `rulesets-test-run-screens.test.tsx` stays unchanged and green.

## 4. Remaining tests (Should)

- [x] 4.1 AC-S9A-22 and AC-S9A-23 passed-date tests rewritten without sleeps (design D5); no `setTimeout` or `sleep` left in the file.
- [x] 4.2 AC-S9A-23 equal-date boundary returns 409; AC-S9A-21 a draft with no date is in force at approval time.
- [x] 4.3 AC-S9A-20: a Draft and an In review version with values that change the outcome are never used by a new decision or a replay.
- [x] 4.4 AC-S9A-18: the application decided under v3 carries the v3 values (outcome or band and authority limit), not only the version string.
- [x] 4.5 A PUT of a draft by a user who is not the maker answers 403; two concurrent `POST /rulesets` get distinct version numbers (and one draft is not lost).

## 5. Docs

- [x] 5.1 `docs/acceptance/s9a-ruleset-publish.md`: reword AC-S9A-05, add AC-S9A-29 to 33 (and Tests columns); update the criteria count in the STATUS row and `docs/STATUS.md` note. No change to `docs/deferrals.md` (nothing dropped). No change to AGENTS.md, `docs/adr`, `openspec/config.yaml`, agents or skills.

## 6. Gates (run by /ship-change, not by hand)

- [ ] 6.1 Narrow gate: eslint on changed files, typecheck of `packages/base`, `packages/core`, `apps/backoffice` and `apps/api`, changed and related tests only; schema canary because a migration is added; one test command at a time on `whitebank_test_s9a_fixes`.
- [ ] 6.2 F1, F2 and F6 suites unedited and green.
- [ ] 6.3 Independent test-engineer, spec-review, code-review in fresh agents; rules-auditor on the backend change.
- [ ] 6.4 Under the heavy lock: UI critique, layout check at five widths, real-API walkthrough as Celia (maker) and Leo (checker): draft, edit, submit, approve with a date, a scheduled version, roll back to v1 refused. Release the lock afterwards.
- [ ] 6.5 Drift check, retro (propose-only), merge develop into the branch, archive on the branch, PR draft. Do not push.
