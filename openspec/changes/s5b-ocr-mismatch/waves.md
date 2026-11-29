# Waves: s5b-ocr-mismatch

Status: approved
Preset: full (the change touches a state machine, the Auto-approved to Referred move, an immutable table and a new simulated port, so the `rules-auditor` review runs).
Branch: `feat/s5b-ocr-mismatch` (one branch and one PR; merge develop into it before the PR; no push by agents).
Design gate: met (`PRODUCT.md` and `DESIGN.md` exist). The income check block, the case-view line and the queue label are shaped in 5.0 (added by this plan, not in tasks.md) before wave 3 UI work.
Pre-flight: change folder complete (proposal, design, tasks, five spec deltas, acceptance file); `proposal-verifier` APPROVE with two non-blocking fixes, both applied (thin-file requirement MODIFIED, malformed means 1 attempt); the previous slice (S5a) is Done in `docs/STATUS.md`.
Deadline: feature cutoff Monday 30 Nov 6 PM; whatever is not merged then is dropped.
Gate: the NARROW gate (eslint on changed files, typecheck on affected packages, only changed and related tests, canary specs once because a migration is added), own database `whitebank_test_s5b_ocr_mismatch`, one test command at a time, the heavy lock (`mkdir C:/wbc/.heavy.lock`) taken before any browser or dev-server step and released after, no process stopped that this session did not start.
Shared-file owner: the main session: migration `1764009000000_income_checks.ts` (own range only), `entities.ts`, `app.module.ts`, `package.json` and the lockfile, `packages/contracts/src/*`, `packages/core/src/shared/*` (`simulators.ts`, `decision.ts`, DTOs), `apps/api/src/test-utils.ts`, `case-view.tsx`, and the docs (`STATUS.md`, `ROADMAP.md`, `deferrals.md`, `assumptions.md`, `architecture.md`). A parallel agent reports the change it needs instead of editing these.
Agent cap: 3 at a time. Every agent first checks its worktree holds the feature branch's latest commit, reads `PRODUCT.md`, `DESIGN.md`, the change's specs and design and the acceptance file, and loads `nestjs-conventions` or `web-conventions`. Test database per agent: `whitebank_test_s5b_<letter>`.

## Wave table

| Wave | Sections (tasks) | Mode | Owner | AC ids | Priority |
|---|---|---|---|---|---|
| 1 | Contracts freeze: 1.1, 1.2, 2.1, 2.2, empty `income-verification` module (handler stub, `raisedTriggersFor` signature) and wiring, 3.4 test helper | Serial | Main session | none directly; unblocks all | Must |
| 2 | A: 1.3 pure rules (`parseIncomeLine`, `compareIncome`), 3.1 simulated OCR adapter with the `ocr` switch, OCR port conformance test (4.7 adapter part) | Parallel | Agent A | AC-S5B-01, 03, 07, 08 (unit level) | Must |
| 2 | C: 5.1 `lib/documents-model.ts` (`incomeCheckView`), `lib/history-model.ts`, `lib/referral-model.ts` and their unit tests (pure functions only) | Parallel | Agent C | AC-S5B-17 (model), 13 (sentences) | Must |
| 2 | T: 4.2 to 4.13 acceptance tests from the acceptance file and frozen contracts (folder `apps/api/src/acceptance/s5b`), held unmerged until wave 3 lands | Parallel | `test-engineer` | AC-S5B-01 to 16 (Must); 15 Should | Must |
| 2 | 5.0 Shape the income check block, case-view line and queue label (`screens.md`, `/impeccable shape`, with the user) | Serial, alongside | Main session | AC-S5B-17 | Must |
| 3 | B: 3.2 handler and transaction, 3.3 read side (`documents.service` view, `decision.service` `raisedTriggers`, `referral.service` fallback), unit tests | Parallel | Agent B (after wave 1 and agent A merged) | AC-S5B-01 to 16 | Must |
| 3 | D: 5.2 `documents-panel.tsx` income block and its UI tests at two widths (5.4 panel part) | Parallel | Agent D (after wave 1, 5.0 and agent C) | AC-S5B-14, 17 | Must |
| 3 | 5.3 `case-view.tsx` raised trigger, 5.5 stale-offer check, 5.4 case-view and queue tests | Serial | Main session (shared file) | AC-S5B-17 | Must |
| 4 | Integration: merge A, C, B, D, then T; run the held acceptance tests; 4.1 S5a suites unedited with any invalidated assertion named; 4.14 F1, F2, F6, S3 unedited; lint, typecheck, canary specs once | Serial | Main session | all; AC-S5B-16 | Must |
| 5 | Reviews and delivery: `rules-auditor`, `/spec-review`, real-API walkthrough (Maria payslip 120,000.00 becomes Referred, queue, case view, panel; ocr outage), `/impeccable critique` and layout check at 375 and 1280 px, `/code-review`, docs 6.1 to 6.3, merge develop, archive, PR draft (no push), retro lines | Serial | Main session | all | Must |

Wave 2 holds three agents (A, C, T) with disjoint folders while the main session shapes the screen. Wave 3 holds two agents (B, D) while the main session edits `case-view.tsx`. No criterion is Should-droppable except AC-S5B-15 (log check), which still runs; a criterion that cannot finish is moved whole to `docs/deferrals.md`, never left half-built.

## Sections: folders, dependencies, tests

- **Contracts freeze (main).** `packages/contracts` (OcrPort, OcrResult, `parseOcrResult`, `PortName` `ocr`), `packages/core/src/shared` (`ocr` switch, `RF_INCOME_MISMATCH`, `IncomeCheckDto`, optional DTO fields), `packages/base` (entity, migration, empty module exported and wired), `apps/api/test-utils.ts`. Commit before wave 2.
- **A: rules and adapter.** Folders: `packages/base/src/income-verification/rules`, `packages/base/src/simulators/ocr*` only. After: freeze. Reports any change it needs to `switches.ts` or the simulators module.
- **C: UI models.** Folders: `apps/backoffice/lib/documents-model*`, `history-model*`, `referral-model*` only. After: freeze (DTOs).
- **T: acceptance tests.** Folder: `apps/api/src/acceptance/s5b` only (`test-engineer`, test files only), from the acceptance file and the frozen contracts. Stored values they assert are named in the specs and design (outcomes `matches|mismatch|not_read|unavailable`, history actions, `RF_INCOME_MISMATCH`, attempts 3 for outage and timeout and 1 for malformed, Maria declared 90,000.00). They fail until wave 3 lands.
- **B: handler and read side.** Folders: `packages/base/src/income-verification` (except `rules`), plus the three read-side edits in `documents`, `decisioning` and `referral` (no other owner in wave 3). After: freeze and A. Reports shared-file changes instead of editing them.
- **D: panel block.** Folders: `apps/backoffice/components/documents-panel.tsx` and its test only. After: freeze, 5.0 and C.
- **Integration and delivery (main).** As in the table; S5a suites are run first and each assertion the new check invalidates is named in the PR description.

## Conflicts resolved in the plan

- `case-view.tsx`, `entities.ts`, `app.module.ts`, `simulators.ts` and the roadmap and status docs are shared with other slices: the main session edits them once, in wave 1, wave 3 and wave 4, merging develop before the PR and touching only this slice's rows.
- Agent B edits three modules' read paths (documents, decisioning, referral) alone in wave 3; no other agent touches those folders then.
- Seed data: none, so no tracked seeder (design 12).

## UI check result (ship-change step 5)
- Reviews first (fresh agents, read-only): `code-review` no blocking findings (one note, the module listed twice in `app.module.ts`, fixed); `rules-auditor` PASS; `spec-review` one blocker (a renamed scenario inside a MODIFIED block, would be refused at archive), fixed in the delta, change revalidated.
- `/impeccable critique`, two isolated assessments one after the other: A scored 25/40 with one P1 (the income block rendered twice for a single version, in the row and in the Versions list); B (detector 0 findings, contrast at least 6.04:1, 44 px targets, focus ring visible, no overflow, console clean) found no P0 or P1. The P1 is fixed in `documents-panel.tsx` (the Versions list shows the check only for earlier versions), proven live (one chip, one "Current", one group) and by a new test. Open P2/P3, not fixed here: "Latest" and "Current" are two markers for one fact; Verify is the loudest control under a mismatch; no Upload control on a proof of income row once a file exists although the unavailable text says to upload again; the raised trigger leads with the raw code; no space between the figure and the Simulated label for screen readers. Snapshot: `.impeccable/critique/2026-11-29T17-40-15Z__apps-backoffice-components-documents-panel-tsx.md`.
- Layout check at 375, 768, 1280, 1920 and 2560 px on `/referrals` and two cases with the Documents panel open: no overflow, centred, no header problem; the only findings are three 20 px `decision` radios in the existing Recommendation form (not this slice; the S5a check found the same).
- Real-API walkthrough (API 3151, console 3150, own database `whitebank_test_s5b_walk`, dropped afterwards; heavy lock taken after waiting for another session and released) as the loan officer: Maria (Auto-approved) uploaded a payslip stating 120,000.00 through the panel: the check showed "Income mismatch", stated PHP 120,000.00, declared PHP 90,000.00, +PHP 30,000.00, "Simulated", "Current"; after the upload the case header read Referred and "Referred because the income does not match the payslip", the decision area listed RF_INCOME_MISMATCH with "Raised from a document check (simulated)", the offer was gone, the recommendation form was open and the history read "The simulated OCR read the proof of income, version 1: it does not match the declared income, so the case was referred". The referral queue listed Maria with "Income does not match the payslip" beside Joel's "Thin credit file". With the `ocr` switch at outage (set by the demo operator) an upload on Joel's case was stored and showed "OCR unavailable" with its help line; the switch was set back to off. Console: one favicon 404 only (also on develop). The role refusals are covered by the acceptance suite (AC-S5B-12), not re-walked here.
- Not walked in the browser: the Matches and Could not be read states (covered by panel tests) and other roles' views of the panel.
