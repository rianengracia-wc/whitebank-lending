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
- **Serial wave** (always wave 1, the contracts freeze): do it in this session, following `tasks.md` and the `nestjs-conventions` or `web-conventions` skill.
- **Design gate for UI work:** before any agent builds a screen, `PRODUCT.md` and `DESIGN.md` must exist (`/impeccable init`, then `/impeccable document`, with the user) and every new screen has been shaped (`/impeccable shape`). A UI agent loads `web-conventions` and `DESIGN.md` first and follows the layers (components render; `lib/queries.ts`, `lib/resources.ts` and pure functions in `lib/` own the rest). A new API route a screen calls also gets its proxy allow-list entry in the same wave. Do not build UI first and polish it afterwards.
- **Parallel group:** spawn one Agent per section with `isolation: "worktree"`, in the background, at most 3. Send the spawns one call at a time, not in one message: creating several git worktrees at the same moment can fail (`failed to read .../worktrees/<id>/commondir`); if one spawn fails, send it again alone. Each gets: its tasks, the folders it owns, its AC ids, the skill to load, and "do not edit migrations, module wiring, package.json or the lockfile; report the change you need". Spawn the `test-engineer` for the slice's Must criteria in the same group.
- **Every parallel agent starts by checking its base:** its worktree must contain the feature branch's latest commit (`git merge-base --is-ancestor <feature-sha> HEAD`); if not, `git merge --ff-only <feature-branch>` before doing anything else. It then reads the change's specs, design and tasks. After it finishes, confirm its branch was based on the feature commit before merging.
- **After each wave:** merge the worktree branches into the feature branch, apply the reported shared-file changes, then run the scoped gate: `turbo run lint typecheck test --filter=...[<feature-sha-before-the-wave>]` (only the packages the wave changed and what depends on them; add `--concurrency=1` when a DB test runs). The wave is done only when it passes. The full cache-bypassed gate (`lint typecheck build` plus `pnpm exec turbo test --force --concurrency=1` (`pnpm test --force` hands `--force` to pnpm, which rejects it)) runs once, before the criteria check and again before the PR draft, not after every wave. Tick `tasks.md`, set the STATUS.md row to In progress, and commit with a Conventional Commit.

## 3. Criteria check
Every Must acceptance criterion in scope has a passing test whose name contains its AC id (grep the test names, run the tests). List any that do not and stop. Should criteria are reported, not required. Also run the fresh-clone check once, after the last commit (not after every wave): clone the branch, `pnpm install --frozen-lockfile`, lint, typecheck, test, build, from a short path such as `C:\wbc` on Windows (a deep path can exceed the 260-character limit and make Vitest fail to start). Run it as CI does: `CI=true`, and a database named as in `.github/workflows/ci.yml` (today `whitebank_test`), not your usual local test database, so a guard or setting that depends on the name cannot pass here and fail in CI.

## 4. Reviews, in fresh agents
Run in parallel, none in this session: `/spec-review`, the `rules-auditor` agent (`full` preset only), and `/code-review`. Blocking findings go back to a fix in this session, then the reviews rerun, up to 3 rounds, then stop and ask the user.

## 5. UI check
If the change touches `apps/backoffice`:
- Run `/impeccable critique` on the new or changed screens (two isolated assessments) and fix the P0 and P1 findings before anything else.
- Run `docs/ui-checks/layout-check.md` (375, 768, 1280, 1920 and 2560 px) for every screen the slice adds or changes; it must report no failures. Tell the critique agents to look at 1920 px and at every form and dropdown, not only 1280 and 375.
- Start the walkthrough servers only after the last code change and a successful `build` of every app (a gate that stops at lint never builds, and a running `next start` serves missing chunks once `.next` is rebuilt under it), on ports that nothing else holds (check `netstat` first: an older server on 3000 or 3001 answers instead of yours, and you must not stop it). Stop them when the check is done.
- Walk the slice's journey against the real running API, not mocks, with the Playwright MCP, as every role the journey uses, loading every screen the slice adds (no hidden action, no console errors). Mocked proxy and UI tests cannot see a missing route or allow-list entry; this step does. Run the committed Playwright specs too if they exist.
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
Rewrite `openspec/changes/<id>/ship-state.md` (committed with the wave) as plain `Key: value` lines: `Status:` (running, waiting-human, blocked or done), `Wave:` (number done, e.g. `2 of 5`), `Gates:` (each passed gate with its commit sha, e.g. `proposal APPROVE; wave 1 scoped gate @ 197f3bb`), `Open decisions:` (what the human must answer, or `none`), `Last result:` (one line). `/run-slices --status` reads exactly these keys.
