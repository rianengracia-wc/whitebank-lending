# Waves: ci-deploy-dry-run

Preset: light (CI workflow and docs only; no money, permissions, state machine or UI, so no rules-auditor).
Status: approved

Not a numbered slice: no row in docs/PLAN.md, no acceptance file, no contracts to freeze, no UI. Pre-flight slice-done and design-doc checks do not apply.

| Wave | Sections | Mode | Owner | Scenarios | Priority |
|---|---|---|---|---|---|
| 1 | 1 Workflow (1.1 to 1.4), 2 Docs (2.1, 2.2) | serial | main session | all five of the delta spec | Must |

Why one serial wave: the only code file is `.github/workflows/ci.yml` (a shared root file, owned by the main session), and the docs edit depends on what 1.2 shows. Nothing is disjoint enough to parallelize.

Shared-file owner: main session (`ci.yml`, `docs/deployment.md`).

Test notes:
- 1.2 runs against its own scratch Postgres database, never `whitebank_test` or a shared one (own DB rule).
- 1.3 uses temporary failing migration and seeder edits, reverted before commit; `git diff` must show none of them.
- No existing test asserts a defect this change fixes, so none is invalidated.
- Merge `develop` before the PR (#32 touched process docs; `ci.yml` may also have moved).
