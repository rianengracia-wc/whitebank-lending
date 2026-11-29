## Why

A checker approving a rule-set change today sees only the field diff (bands and limits, AC-S9A-04). They cannot see what it does to real decisions, which is the point of LND-DEC-004: "run a draft rule set against sample or historical applications and compare outcomes with the live version before publishing". S9b (the second cut of S9, `docs/ROADMAP.md`) adds that harness, building on the S9a versions, review step and maker-checker.

Ticket: none (this project uses no ticket keys). Requirement: LND-DEC-004 (In after this slice); LND-DEC-003, LND-NFR-011 and LND-NFR-009 are touched. Acceptance criteria: `docs/acceptance/s9b-decision-test-harness.md` (AC-S9B-01 to 10; Must: 01 to 09).

## What Changes

- **Run a version over past decisions.** `POST /rulesets/{id}/test-run` takes any rule-set version (Draft, In review, Published, Archived) and re-decides every decided application of the product from the inputs stored in its decision record, using the same pure `decide` the replay uses. No port is called and nothing is written to decisions, applications, check results or case history.
- **Compare with the live version and the stored decision.** The live version (Published, in force) is run over the same stored inputs. Each row shows the stored, live and tested outcome, score, band and reason codes, and what changed against the live version and against the stored decision (outcome, score, reason codes added and removed), so a difference caused by an older pinned version is not mistaken for the draft's effect. The summary counts tested and not run, and for each comparison the unchanged and changed rows and each outcome change (for example auto-approve to refer). A record whose inputs cannot be run is listed as not run with a reason; the run still succeeds.
- **Change-log entry.** Every run is recorded in the S9a append-only change log (new action `test_run`, with the counts in the note). Result rows are not stored.
- **Screen.** The rule-set review screen gets a "Test against past applications (simulated)" panel: summary, table of differing applications, empty state, shown to the checker on an In review version before approve and reject.
- **Access.** Same two roles as S9a (`manage_rulesets`). No new role, app or login.
- **Left out:** shadow mode and champion/challenger (LND-DEC-009, a different requirement, named in `docs/deferrals.md`). LND-DEC-004 itself is built whole: it says "sample or historical" and the historical applications are built (A-S9b-1). Approval is not blocked until a test is run (A-S9b-2).
- **No change to** `decide`, the decision record, the replay endpoint, S9a publish and rollback behavior, money handling, or the F1, F2 and F6 suites. Not **BREAKING**.

## Capabilities

### New Capabilities
- `decision-test-harness`: running a rule-set version over stored decision inputs, the comparison with stored decisions, the change-log entry, the access rule and the review-screen panel (LND-DEC-004).

### Modified Capabilities
- `ruleset-publishing`: the change log also records test runs, so the requirements "Every change is logged and only the two rule-set roles use these routes" and "The change log and the approvers can be read by the rule-set roles" name the new `test_run` step (the AC-S9A-09 and AC-S9A-26 scenarios are kept).

## Impact

- `packages/core`: DTOs for the test run, the pure comparison and summary functions, `test_run` added to the change-log actions.
- `packages/base`: migration `1764008000000` (widens the change-log action check), a harness service and one route in the existing `rulesets` module, reading decision records read-only.
- `apps/api`: route list in `openapi.spec.ts` gains one route.
- `apps/backoffice`: one panel on the rule-sets screen, a pure model in `lib/`, one resource and one mutation.
- `docs`: acceptance file, deferrals, ROADMAP row for LND-DEC-004, STATUS row, assumptions A-S9b-1 to 3. No change to AGENTS.md, `docs/adr`, `openspec/config.yaml` or agent files.
