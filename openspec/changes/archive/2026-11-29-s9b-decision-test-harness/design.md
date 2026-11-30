## Context

S9a gave rule-set versions a state, maker-checker publish and an append-only `ruleset_change_log` (`packages/base/src/rulesets`). A checker sees a field diff only. The decision record stores the full inputs snapshot (`DecisionInputs`) and the version string, and `DecisionService.replay` re-runs the pure `decide(inputs, config)` for one application against its pinned version (AC-F1-16). `decide` is pure, so the same call over many records, with a different config, is the harness. A draft changes only bands and authority limits (A-S9a-2), so only band outcomes can move, but the harness does not assume that: it runs whatever config the version holds.

## Goals / Non-Goals

**Goals:** run any version over all decided applications from stored inputs; compare with the live version and with each stored record; log each run; show it to the checker on the review screen; F1, F2, F6 and S9a untouched.

**Non-Goals:** hand-made sample inputs (the requirement's "or" is met by historical), blocking approval until a test is run, shadow mode and champion/challenger (LND-DEC-009), storing results, changing `decide`, the replay or decision records.

## Decisions

**D1. Reuse `decide`, leave the replay alone.** The harness imports `decide` from `decisioning/rules/decide` and runs it per record. `DecisionService.replay` stays as is (one application, its own pinned version); the harness is the many-records, chosen-version sibling. Alternative, parameterise the replay with a version: rejected, it changes a frozen F1 path for no gain.

**D2. Pure comparison in core.** `packages/core` gains `compareDecision(base, tested)` (outcome, score, band, reason-code set; returns the list of changes) and `summariseTestRun(rows)` (counts per comparison and outcome-change counts), with unit tests. Each row is compared twice: tested against the stored record, and tested against the live version run over the same inputs. Reason codes compare as a set of `code`. A knockout has null score and band; null equals null.

**D3. One read-only transaction.** The service opens `START TRANSACTION READ ONLY` (typeorm `m.query`), loads the version (404 if missing) and the live version (the Published one in force, the same lookup S9a uses), then selects decision records joined to applications and applicants for the version's product and tenant, ordered by decision time. The database refuses any write inside it, which backs AC-S9B-03. All records, no cap (shortcut: loaded in memory, fine for MVP volumes; page or stream when a tenant has tens of thousands). Alternative, SQL-side re-decision: impossible, the rules are code.

**D4. A bad record is a row, not a failure.** `decide` runs inside try/catch per record; a throw becomes `status: 'not_run'` with a fixed reason text ("The stored inputs are incomplete or cannot be evaluated"), never the raw error, so no personal data leaks (AGENTS non-negotiable).

**D5. Route and DTO.** `POST /rulesets/{id}/test-run` (200) on the existing rule-set controller, whose class guard is already the two roles; the service re-checks `manage_rulesets` like the others. POST because it writes a log entry; the body is empty. Response `RuleSetTestRunDto`: `ruleSetVersion`, `inForceVersion`, `simulated: true`, `summary` (`tested` is every decided application considered, `notRun` of them, row counts `unchanged` and `changed` (changed: a difference against either baseline), and `vsStored` and `vsLive`, each `unchanged`, `changed`, `outcomeChanges: {from, to, count}[]`), `rows` (all of them; the screen filters). Row: `applicationId`, `applicantName`, `storedVersion`, `stored`, `live` and `tested` (`outcome`, `score`, `band`, `reasonCodes: string[]`; `live` and `tested` null when not run), `status` (`unchanged` when both comparisons are empty, `changed`, `not_run`), `changesVsStored`, `changesVsLive`, `reason`.

**D6. Change log.** Migration `1764008000000_ruleset_test_run.ts` replaces the action CHECK on `ruleset_change_log` with one that also allows `test_run`. After the read-only transaction ends, a second small transaction inserts the log row (version, actor, note `tested 12, changed 2, not run 0`) through the existing log writer. If the insert fails the run returns an error rather than a result nobody logged. `RULESET_CHANGE_ACTIONS` gains `test_run`. The down migration restores the old check and is valid only while no `test_run` rows exist (the log is append-only); stated in the file.

**D7. Screen.** `components/rulesets-screen` gets a `TestRunPanel` for the selected version. Pure functions in `lib/ruleset-test-model.ts` (summary sentence, outcome-change labels, row-to-display, differing rows first, empty state) carry the logic. Placement is structural, not a function: the panel renders in the version Details under the field diff, and the version row's Approve and Reject buttons are in the same row above it (screens.md). One resource `runRuleSetTest(id)` and one mutation in `lib/queries.ts`; no fetch in components. Labelled "simulated". Stacks on phone, table on desktop.

## Risks / Trade-offs

- **Existing tests touched by the `ruleset-publishing` delta:** none change. The scenarios AC-S9A-09 and AC-S9A-26 (`apps/api/src/acceptance/s9a/ruleset-publish.acceptance.spec.ts`, `packages/base/src/rulesets/rulesets.changelog.spec.ts`) keep their steps; the delta only adds `test_run` to the list of recorded actions. `schema.spec.ts` counts one more migration and `openapi.spec.ts` lists one more route.

- **Seeded decision records may hold partial snapshots** (summarise already tolerates fixture rows) → they show as not run, which is the intended behavior and is tested (AC-S9B-04).
- **Two baselines.** The stored record may be an older version than the live one, so a single comparison could blame the draft for an older pinned version's result. Each row carries both comparisons and names the stored version. Cost: one extra `decide` per record. Stated as A-S9b-3.
- **Not gated.** A checker can approve without testing; S9a approval stays unchanged so its suite is untouched (A-S9b-2).
- **Shared files likely to conflict with parallel slices**: `roles.ts` (not touched here), `entities.ts` (not touched), `seed-data.ts` (not touched), `app.module.ts` (not touched, same module), `openapi.spec.ts` (one route line), `schema.spec.ts` (one migration in the count), STATUS and ROADMAP (own rows only). Rebase on develop before the PR.

## Assumptions (to record in docs/assumptions.md)
- **A-S9b-1** LND-DEC-004 says "sample or historical"; either satisfies it, and the historical applications are built. This is not a deferred half: nothing of the requirement is left out, so nothing is listed in deferrals for it.
- **A-S9b-2** The harness is advisory: it is shown to the checker before approval, but approval is not blocked without a run.
- **A-S9b-3** Every decided application is run and compared two ways: with its stored decision record (the version it was pinned to) and with the live version run over the same stored inputs (the PRD's "compare with the live version"). They are the same for applications decided under the live version.

## Worth adding later
- Hand-made sample applications as a second input to the harness (the PRD says "sample or historical"; historical is built, A-S9b-1).
- A rule that blocks approval until a test of that version has been run (A-S9b-2), and the test result shown on the Approve button.
- Paging and a rate limit for very large histories, and a stored result (so a checker can see which run they relied on, with a time).
- Staff wording for reason codes in the result rows (the contract carries codes only), and a link from each row to its case.
- Shadow mode and champion/challenger (LND-DEC-009), which would reuse the same comparison.
- No ADR was needed: the harness adds no new boundary, it reuses the pure decision function and the S9a change log (ADR-005 is respected, no decision record is touched).

