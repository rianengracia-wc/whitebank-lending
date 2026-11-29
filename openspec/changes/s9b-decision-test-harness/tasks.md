## 1. Contracts (core, first; frozen before anything else)

- [x] 1.1 Add `test_run` to `RULESET_CHANGE_ACTIONS` and the DTOs `RuleSetTestRunDto`, summary and row in `packages/core/src/shared/rulesets.ts` (AC-S9B-01, 02, 07)
- [x] 1.2 Add the pure `compareDecision` and `summariseTestRun` in `packages/core` with unit tests: outcome, score, band, reason-code set, knockout nulls, outcome-change counts, both comparisons (stored and live) (AC-S9B-02, 06)

## 2. Data

- [x] 2.1 Migration `packages/base/src/migrations/1764008000000_ruleset_test_run.ts`: replace the action CHECK on `ruleset_change_log` to allow `test_run`; down restores it (valid only with no `test_run` rows); update the migration count in `schema.spec.ts` (AC-S9B-07)

## 3. Backend

- [ ] 3.1 Harness method in the `rulesets` module: guard `manage_rulesets`, 404 for an unknown version, read-only transaction, load the live version and the decision records with applicant for the version's product, run `decide` per record for the live and the tested config in try/catch, build rows and summary; no port, no write to decisions (AC-S9B-01, 02, 03, 04, 05, 06)
- [ ] 3.2 Write the `test_run` change-log row with the counts in a second transaction after the read (AC-S9B-07)
- [ ] 3.3 Route `POST /rulesets/:id/test-run` (200) on the existing controller; add it to the route list in `apps/api/src/openapi.spec.ts` and the OpenAPI document (AC-S9B-08)

## 4. Tests (one per scenario, named with the AC id; success, invalid input, unauthorized)

- [ ] 4.1 AC-S9B-01, 02: rows and differences for a band-raising draft; summary counts and outcome-change counts
- [ ] 4.2 AC-S9B-03: ports spy not called; decision records, applications, check results and case history identical before and after
- [ ] 4.3 AC-S9B-04, 05: fixture record with partial inputs is not run and the rest returns 200; unknown id 404 and no log row
- [ ] 4.4 AC-S9B-06: the pinned version gives no difference against the stored record, the version in force none against the live version; a band-only draft changes exactly the applications between the thresholds; a record pinned to an older version differs from live but not from itself (AC-S9B-02)
- [ ] 4.5 AC-S9B-07: change-log entry with actor and counts; no update or delete statement on the log in the module (same approach as `rulesets.changelog.spec.ts`)
- [ ] 4.6 AC-S9B-08: 401 without a token, 403 for the six other roles, maker on a Draft and checker on In review succeed
- [ ] 4.7 AC-S9B-10: seeded demo, draft above Maria's stored score moves her to refer
- [ ] 4.8 Run the F1, F2, F6 and S9a suites unedited and green

## 5. Staff screen (after the API contract and OpenAPI are fixed)

- [ ] 5.1 `lib/ruleset-test-model.ts` with unit tests: summary sentence, outcome-change labels, differing rows first, empty state, panel placement before approve and reject (AC-S9B-09)
- [ ] 5.2 `lib/resources.ts` entry and `lib/queries.ts` mutation for the run
- [ ] 5.3 `TestRunPanel` in `components/rulesets-screen`: action, summary, differing-rows table, empty state, API error message, "simulated" label; phone and desktop layout
- [ ] 5.4 Screen tests: panel shown to the checker on an In review version, API refusal message, empty state, layout check at phone and desktop widths

## 6. Docs (own rows only; rebase on develop first)

- [ ] 6.1 `docs/assumptions.md`: A-S9b-1 to A-S9b-3
- [ ] 6.2 `docs/deferrals.md`: remove the LND-DEC-004 row; keep shadow mode / champion-challenger (LND-DEC-009) listed under S9 rest. No half of LND-DEC-004 is listed
- [ ] 6.3 `docs/ROADMAP.md`: LND-DEC-004 to In, S9 rows; `docs/STATUS.md`: S9b row
- [ ] 6.4 Rule-set module README paragraph on the harness; AI evidence lines logged for this slice
