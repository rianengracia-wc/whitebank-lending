---
name: ship-change
description: "User-invoked only. Do NOT auto-invoke. Runs an approved waves.md for one change: verify the proposal, fan out parallel worktree agents, merge, review in fresh agents, UI critique and real-API check, drift check, retro, archive, PR draft. Never pushes or merges."
---

# ship-change

Input: a change id with `openspec/changes/<id>/waves.md` at `Status: approved`. If it is missing or a draft, stop and say to run `/plan-change` first.
Run from the repo root on a feature branch (`feat/<id>`; create it from `develop` if needed). The tree must be clean and the repo must have a commit. One slice is one branch and one pull request: the archive and spec sync (step 8) happen on this branch before the PR, never in a separate branch or PR after the merge.

Resume: if `openspec/changes/<id>/ship-state.md` exists, read it first and continue from its wave and open decisions (check `git log` for the recorded sha); do not rely on a compacted summary. Write it as in "Ship state" below.

Gates: stop and ask the user at the proposal verdict, after 3 failed review rounds, at the UI check, and at the PR draft. Never skip a gate. Never merge to `main`.

## 1. Proposal gate
Run the `proposal-verifier` agent on the change. `APPROVE` continues; `REJECT` stops and lists the reason; `ESCALATE` asks the user.

## 2. Execute the waves, in order
- **Serial wave** (always wave 1, the contracts freeze): do it in this session, following `tasks.md` and the "API conventions" or "Frontend conventions" section of `AGENTS.md`.
- **Design gate for UI work:** before any agent builds a screen, `PRODUCT.md` and `DESIGN.md` must exist (`/impeccable init`, then `/impeccable document`, with the user) and every new screen has been shaped (`/impeccable shape`). A UI agent reads the "Frontend conventions" section of `AGENTS.md` and `DESIGN.md` first, writes each test before the code it covers (a test it has not seen fail proves nothing), and follows the layers (components render; `lib/queries.ts`, `lib/resources.ts` and pure functions in `lib/` own the rest). A new API route a screen calls also gets its proxy allow-list entry in the same wave. Do not build UI first and polish it afterwards.
- **Parallel group:** spawn one Agent per section with `isolation: "worktree"`, in the background, at most 3. Send the spawns one call at a time, not in one message: creating several git worktrees at the same moment can fail (`failed to read .../worktrees/<id>/commondir`); if one spawn fails, send it again alone. Each gets: its tasks, the folders it owns, its AC ids, the skill to load, and "do not edit migrations, module wiring, package.json or the lockfile; report the change you need". Spawn the `test-engineer` for the slice's Must criteria in the same group. Vitest cannot start inside a worktree whose path contains `.claude` (`ERR_PACKAGE_IMPORT_NOT_DEFINED`), so a UI agent runs lint and typecheck, writes its tests, and reports "tests not run"; the main session runs them with `pnpm exec vitest run <files>` in the feature checkout right after the merge.
- **Every parallel agent starts by checking its base:** its worktree must contain the feature branch's latest commit (`git merge-base --is-ancestor <feature-sha> HEAD`); if not, `git merge --ff-only <feature-branch>` before doing anything else. It then reads the change's specs, design and tasks. After it finishes, confirm its branch was based on the feature commit before merging.
- **Every worktree agent prepares its tree:** a fresh worktree has no `node_modules` and no built `dist`. Tell each agent to run `pnpm install --frozen-lockfile --prefer-offline` first, and to build the changed packages (`pnpm exec turbo run build --filter=<package>...`) before running API tests, because those import `@whitebank/base` from its built output; after any edit to `packages/base` it rebuilds before re-running.
- **After each wave:** merge the worktree branches into the feature branch, apply the reported shared-file changes, then run the narrow gate, on this worktree only (the whole-package test suites are CI's job: each API acceptance file migrates and reseeds the database, so running them from several sessions at once times out). `CHANGED=$(git diff --name-only <base>...HEAD)` where `<base>` is the feature sha before the wave, or `develop` for the last run before the PR draft. (1) lint the changed files only: `pnpm exec eslint $CHANGED_TS_FILES`. (2) `pnpm turbo run typecheck --filter=...[<base>]`. (3) tests: only the changed and related test files, never a whole package: in `apps/api` and `packages/base` `pnpm exec jest --runInBand --findRelatedTests $CHANGED_SRC_FILES` plus the test files the slice added; in `apps/backoffice` and `packages/ui` `pnpm exec vitest related --run $CHANGED_SRC_FILES` plus the added test files; plus the tests whose names carry the wave's AC ids. (4) run a canary spec only when the wave touched what it watches: `openapi.spec.ts` for routes, `schema.spec.ts` for migrations, `roles.spec.ts` for roles or actions, `nav.test.ts` for navigation, `server.test.ts` for the BFF allow-list. Use a database of your own for the run, named for the slice (`DATABASE_URL=postgresql://postgres:postgres@localhost:5432/whitebank_test_<slice-id>`, the name must contain `test`), never the shared default, and never stop a process you did not start. The wave is done only when it passes. There is no full gate and no fresh-clone check in this flow: CI on the PR runs lint, typecheck, build and the full tests of the changed packages (`scripts/ci-scope.mjs`) on a fresh install, and the human merges only on a green CI. Tick `tasks.md`, set the STATUS.md row to In progress, and commit with a Conventional Commit.

## 3. Criteria check
Every Must acceptance criterion in scope has a passing test whose name contains its AC id (grep the test names, run the tests). List any that do not and stop. Should criteria are reported, not required. Run only the tests whose names carry the AC ids (a filtered run), not the whole suite.

## 4. Reviews, in fresh agents
Run in parallel, none in this session: `/spec-review`, the `rules-auditor` agent (`full` preset only), and `/code-review`. Blocking findings go back to a fix in this session, then the reviews rerun, up to 3 rounds, then stop and ask the user.

## 5. UI check
If the change touches `apps/backoffice`:
- Browser and server steps (the critique, the layout check, the walkthrough) are the heaviest part of the flow, and several slices run on one machine: run them once, after the last code change, and take the lock first: `mkdir C:/wbc/.heavy.lock` (it fails while another session holds it; wait 60 seconds, retry, and do other work meanwhile). `rmdir C:/wbc/.heavy.lock` as soon as the step ends and you have stopped your own servers and closed your own browser. Never remove a lock you did not take.
- Run `/impeccable critique` on the new or changed screens (two isolated assessments) and fix the P0 and P1 findings before anything else.
- Run `docs/ui-checks/layout-check.md` (375, 768, 1280, 1920 and 2560 px) for every screen the slice adds or changes; it must report no failures. Tell the critique agents to look at 1920 px and at every form and dropdown, not only 1280 and 375.
- Start the walkthrough servers only after the last code change and a successful `build` of only the apps this slice changed (a gate that stops at lint never builds, and a running `next start` serves missing chunks once `.next` is rebuilt under it), on ports that nothing else holds (check `netstat` first: an older server on 3000 or 3001 answers instead of yours, and you must not stop it). Stop them when the check is done.
- Walk the slice's journey against the real running API, not mocks, with the Playwright MCP, as every role the journey uses, loading every screen the slice adds (no hidden action, no console errors). Mocked proxy and UI tests cannot see a missing route or allow-list entry; this step does. Run the committed Playwright specs too if they exist. Keep any helper script for `browser_run_code_unsafe` under `.playwright-mcp/` in the repo: the tool refuses files outside the repo.
- Record the result in `waves.md`, and ask the user at this gate.

## 6. Drift check
Compare `git diff main...HEAD` with the "Where to edit" table in `AGENTS.md`, `docs/architecture.md` and `docs/STATUS.md`. If folders, packages, scripts or the structure changed, print the proposed patch for each file. Do not edit `AGENTS.md` or `docs/adr/`; the user approves those.

## 7. Retro
Read the slice's lines in `docs/ai-evidence.md` and the review findings. For each thing that went wrong or surprised us, propose one rule change (to `AGENTS.md`, a skill or the config) in one line: what happened, which rule would have prevented it. The user approves or rejects each one.

## 8. Archive
Run `/openspec-archive-change <id>` with "Sync now": it creates or merges the main specs, validates them (`openspec validate --specs`) and moves the change to `openspec/changes/archive/`. Fix any link that pointed at the old change folder (STATUS.md). Commit it on this branch. If a review or the user changes the code afterwards, update the specs before the PR.

## 9. Hand off
Set the STATUS.md rows to Done only if every Must criterion passes, otherwise In test. Check the definition of done in `docs/PLAN.md` item by item. Append the change's corrections and rejections to `docs/ai-evidence.md`. Draft the PR body from `.github/pull_request_template.md` (change folder: the archive path) and show it. Do not push, approve or merge; the user pushes and opens the one PR for the slice.

## Ship state (after every wave and at every gate)
Rewrite `openspec/changes/<id>/ship-state.md` (committed with the wave) as plain `Key: value` lines: `Status:` (running, waiting-human, blocked or done), `Wave:` (number done, e.g. `2 of 5`), `Gates:` (each passed gate with its commit sha, e.g. `proposal APPROVE; wave 1 narrow gate @ 197f3bb`), `Open decisions:` (what the human must answer, or `none`), `Last result:` (one line). `/run-slices --status` reads exactly these keys.
