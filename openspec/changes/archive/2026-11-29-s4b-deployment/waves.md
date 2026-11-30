# Waves: s4b-deployment

Status: approved
Preset: light (no money, permissions or state machine is touched, and no screen changes, so no `rules-auditor` and no UI critique or layout check). The seed runner touches demo-user rows and keeps the production guard unchanged; the fresh-agent `/code-review` is told to look at that guard and at the `seeders` migration.
Branch: `feat/s4b-deployment` (one branch, one PR: #20, open into `develop`; the archive happens on this branch before the PR is marked ready).
Design gate: not applicable (no change to `apps/backoffice` screens or `packages/ui`; only `apps/backoffice/vercel.json`).
Pre-flight: change folder complete; `proposal-verifier` APPROVE on 2026-11-29 with three follow-ups, all folded in (tasks 5.3a, 7.5 moved to wave 4, 10.1a). The previous slices (S0 to S4 deliverables, S3b, S9a, S10a on `develop`) are Done in `docs/STATUS.md`, except the held video and e2e rows, which this change does not touch.
State at planning time: tasks 1.1 to 7.4, 7.6 and 8.x were built before this plan existed (outside the flow, told to the main session). The waves below do not rebuild them; they bring them under the flow: sync with `develop`, close the open tasks, then run the review and real-API gates over what exists. Open tasks: 5.3a, 7.5, 9 (user steps), 10.1, 10.1a, 10.2, 10.3, 10.4.
Shared-file owner: the main session (the `seeders` migration and any later migration, `render.yaml`, `.env.example`, `package.json` files and the lockfile, `docs/STATUS.md`, `README.md`). A parallel agent reports the change it needs.
Agent cap: 3 at a time. Every agent starts by checking its worktree has the branch's latest commit, reads the change's specs and design, and loads `nestjs-conventions` for `packages/base` or `apps/api` work.
Test databases: one throwaway database per agent (`s4b_test_<letter>`, name contains `test`); the main session gates run DB suites one at a time. Scratch databases are dropped at the end.

## Wave table

| Wave | Sections (tasks) | Mode | Owner | Scenarios covered | Priority |
|---|---|---|---|---|---|
| 0 | Sync: commit the pending merge of `origin/develop` (conflict in `schema.spec.ts` resolved; seed now creates nine users), rerun migrations on a fresh and a populated database, `pnpm build`, base and api tests, `node --test "scripts/*.test.mjs"` | Serial | Main session | Fresh and upgraded schemas match; Seed on a populated database | Must |
| 1 | Contracts check (1.1 to 1.5, 2.1): confirm the `Seeder` interface, `seed()` signature, the `seeders` migration and its timestamp order against develop's `1764003000000` and `1764003001000`, and that the nine-user seed does not need its own seeder for a fresh deploy | Serial | Main session | Seeders are tracked; Newest migration over existing data | Must |
| 2 | A: `seed.spec.ts` and `schema.spec.ts` gaps after the merge (3.1 to 3.10 re-run, add a test that develop's new seed rows exist on a fresh run) | Parallel | Agent A (folders: `packages/base/src/*.spec.ts`) | all Seeders scenarios | Must |
| 2 | B: deploy scripts (4.x, 5.x, 6.x): add 5.3a static assertions (README rules heading, runbook free-tier section, start script has no manual step) | Parallel | Agent B (folders: `scripts/`) | Rule is written down; Operator reads limits; A merged slice adds a migration | Must |
| 2 | C: docs (8.x, 10.1a): update `docs/submission/design-notes.md` part 7 and write the MODIFIED delta for `submission-deliverables`; keep `docs/deployment.md` true after the merge (nine users, new migrations) | Parallel | Agent C (folders: `docs/`, `openspec/changes/s4b-deployment/specs/`) | Redeploy documented; held-item wording | Must |
| 3 | Gates: scoped gate per wave (lint, typecheck, build, tests for touched packages and scripts), then the full gate (`pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, scripts tests, `node scripts/check-deploy-config.mjs`, `node scripts/check-deliverables.mjs`) | Serial | Main session | all | Must |
| 3 | Fresh-agent `/spec-review` (change against its proposal, tasks and spec deltas) then fresh-agent `/code-review` of the scripts, config and seed runner | Serial | Fresh agents | all | Must |
| 4 | User steps (tasks section 9, numbered in `docs/deployment.md`): merge into `develop`, create the Render Blueprint and the Vercel project, set `API_BASE_URL`, turn Deployment Protection off for Preview | Serial | **User** (agents stop here) | Fresh deploy seeds itself; Seed failure stops the deploy | Must |
| 4 | Real-API walkthrough on the deployed URLs: `scripts/smoke.mjs` as every role against the real Vercel and Render URLs, plus task 7.5 (browser network tab shows only the console's origin, no `Access-Control` header from Render), a redeploy check ("No seeders to run."), and one cold start | Serial | Main session with the user (needs the real URLs) | Healthy deployment passes; Cold start tolerated; Browser calls stay on the console's origin | Must |
| 5 | Drift check (specs, runbook, tasks and code agree, STATUS rows), retro proposals (propose only, no rule files edited), 10.1 STATUS and 10.2 README links, 10.3 URLs only in the PR if the user wants, archive on the branch, PR #20 description updated | Serial | Main session | all | Must |

Wave 2 holds three agents with disjoint folders. Wave 4 cannot start until the user has done the account steps and gives the two URLs; if they are not available before the deadline, the change still archives with task 7.5, the deployed smoke run and the real deployment marked "Not verified" in the PR.

## Sections: folders, dependencies, tests

- **0 Sync.** Main session. The merge of `origin/develop` is staged and uncommitted: `schema.spec.ts` conflict resolved (dynamic migration count), seed test counts moved to nine users. Tests were green after it (base 152, api 591, scripts 45). Commit, then push on approval of the ship-state; no force push.
- **1 Contracts check.** Folders: `packages/base/src/seed.ts`, `migrations/1764002000000_seeders.ts`, `test-support/index.ts`. The migration timestamp sits before develop's `1764003000000`; TypeORM runs pending migrations by name even when older than the last applied, and the wave confirms this on a populated database that already ran the two develop migrations.
- **2 A, B, C.** After 0 and 1. A and B run their own tests; C runs `check-deliverables` and `openspec validate`.
- **3 Gates and reviews.** Reviewers get the diff against `develop` and the change folder, not this conversation.
- **4 Deployed.** The only wave that needs accounts; the smoke test is the walkthrough.

## Conflicts resolved in the plan

- `.claude/commands/plan-change.md`, `.impeccable/critique/...` and other files arrived through the `develop` merge and are not part of this change; the PR diff against `develop` will exclude them once `develop` is merged.
- The seed now creates carlos, celia and leo (added on `develop`). A fresh deploy runs `demo-users` once with all nine. A database that had already recorded `demo-users` before those users existed would not get them; no such database exists yet, so no extra seeder is added, and the rule (a shipped seeder is not edited; new data goes in a new seeder) is stated in the README. The next slice that changes seed data should add a seeder instead of editing one.
- Stated limitation, unchanged: only the newest migration is exercised over populated data.
