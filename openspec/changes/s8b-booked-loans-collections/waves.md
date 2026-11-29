Status: approved
Preset: full (the change touches permissions: two guarded demo-operator routes, and state: stored missed marks and case rows; the `rules-auditor` review is added)

# Waves: s8b-booked-loans-collections

Pre-flight: S8a is Done in `docs/STATUS.md` (rows 51 to 53) and archived; the change has proposal, design, specs and tasks and the verifier approved it; `PRODUCT.md` and `DESIGN.md` exist. Build on develop `01dd918` (rebase and merge develop before the PR). Own database `whitebank_test_s8b`; migration range 1764010...; narrow gates only; one test command at a time; heavy lock (`mkdir C:/wbc/.heavy.lock`) before any browser or dev-server step.

Shared-file owner: the main session (migration, `entities.ts` if touched, module wiring in `dev.module.ts` and `app.module.ts`, `package.json`, the lockfile, `apps/api/src/openapi.spec.ts` route entries, `STATUS.md`, `ROADMAP.md`, `deferrals.md`, `assumptions.md`). A parallel agent reports the change it needs.

| Wave | Sections (tasks.md) | Mode | Owner | AC ids | Priority |
|---|---|---|---|---|---|
| 1. Contracts freeze | 1.1 (read the name join and the exact-list tests; create `whitebank_test_s8b`), 1.2, 1.3 (contracts, DTOs, problem code, mark validation), 2.1 (migration `1764010000000`), route entries in `openapi.spec.ts`; first the acceptance file gets the exact response field names of the mark and booked-loan list answers, and the history kind `installment_missed` | serial | main session | AC-S8B-10, 11, 12, 14, 18, 19 (route list, table, validation) | Must |
| 2a. Independent Must tests | 1.4 and 4.1 to 4.5 for the Must criteria, failing first | parallel | `test-engineer`, from `docs/acceptance/s8b-booked-loans-collections.md`, the specs and the frozen contracts only (never the implementation); writes `apps/api/src/acceptance/s8b/` | AC-S8B-01 to 07, 09 to 12, 15, 17, 18, 19 | Must |
| 2b. Backend rules | 3.1 to 3.5 (figures function, `BookedLoansService`, feed query, collections service columns and history, `BookedLoansController`) | parallel (owns `packages/base/src/simulators`, `packages/base/src/collections`, `packages/base/src/dev`) | implementer agent in an isolation worktree, from tasks and specs, reports the wiring it needs | AC-S8B-01 to 07, 09, 10, 12, 13, 15, 17 | Must |
| 2c. Screens, shaped first | 5.1 to 5.3 (`demo-model.ts`, queries and resources, Demo page, booked tag, link, installments) | parallel (owns `apps/backoffice`); starts only after `/impeccable shape` and a `screens.md` the user confirms; the proxy allow-list entries for the two routes are listed in the section | UI agent in an isolation worktree | AC-S8B-16 | Should |
| 3. Reconcile | run the independent tests against the code; differences are fixed in the code or, if a criterion was unclear, in the acceptance file first; wire the controller in `DevModule` | serial | main session | all Must | Must |
| 4. Should criteria | AC-S8B-08, 13, 14 (tests by the same independent author) and 16 | serial, droppable | main session | those ids | Should |
| 5. Gates, review and docs (run by `/ship-change`) | 4.6, 5.4, 6.1, 6.2: narrow gate per wave, `/spec-review`, `rules-auditor`, `/code-review`, `/impeccable critique`, layout check at 375, 768, 1280, 1920 and 2560 px, real-API walkthrough (book Maria, mark as the demo operator, load as Jun, open the case; one other role for the 403 path), drift check, retro proposals as lines only, archive, PR draft (no push) | serial | main session, fresh agents for the reviews | AC-S8B-18 and all | Must |

Parallel groups: 2a (tests under `apps/api/src/acceptance/s8b` and spec files), 2b (base package folders) and 2c (backoffice) have disjoint folders and no `after:` link; 3 agents, the cap. 2c waits for the confirmed `screens.md`.

Tests the change touches, named so the merge does not stall:
- `apps/api/src/openapi.spec.ts`: `ROUTES` and `S3_ROUTES` gain the two new routes; no other line changes (AC-S8B-11, 18).
- `schema.spec` and `seed.spec`: table and column lists gain `sim_missed_installments`, `collection_cases.application_id` and `missed_installments`; `seed.spec` asserts no installment is marked on a fresh seed and no seeder was added (AC-S8B-19). No seeder is added, so seeder names and counts stay as they are.
- `adapters.spec`, the feed conformance case and the S8a acceptance suite: run in wave 1 before code; they must pass unedited, otherwise stop and escalate (design D8).
- F1, F2, S3 (F6) and S3b acceptance suites: unedited and green; any needed edit beyond the two route entries is an escalation.

Notes
- The test-engineer asserts stored fields only where the acceptance file or spec names the value: source `booked` and `seed`, history kinds `opened` and `installment_missed`, problem code `INSTALLMENT_ALREADY_MISSED`, routes and status codes. Wave 1 adds the answer field names to the acceptance file first.
- Should criteria (AC-S8B-08, 13, 14, 16) are droppable; dropping one means dropping its whole requirement scenario and naming it in `docs/deferrals.md`.
- Gates that need the user stay with the user: the confirmation of `screens.md`, the merge. Nothing is pushed.
