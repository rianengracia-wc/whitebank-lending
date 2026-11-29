---
name: ship-change
description: "User-invoked only. Do NOT auto-invoke. Runs an approved waves.md for one change: verify the proposal, fan out parallel worktree agents, merge, review in fresh agents, drift check, retro, PR draft. Never pushes or merges."
---

# ship-change

Input: a change id with `openspec/changes/<id>/waves.md` at `Status: approved`. If it is missing or a draft, stop and say to run `/plan-change` first.
Run from the repo root on a feature branch (`feat/<id>`; create it if on `main`). The tree must be clean and the repo must have a commit.

Resume: if `openspec/changes/<id>/ship-state.md` exists, read it first and continue from its wave and open decisions (check `git log` for the recorded sha); do not rely on a compacted summary. Write it as in "Ship state" below.

Gates: stop and ask the user at the proposal verdict, after 3 failed review rounds, at the UI check, and at the PR draft. Never skip a gate. Never merge to `main`.

## 1. Proposal gate
Run the `proposal-verifier` agent on the change. `APPROVE` continues; `REJECT` stops and lists the reason; `ESCALATE` asks the user.

## 2. Execute the waves, in order
- **Serial wave** (always wave 1, the contracts freeze): do it in this session, following `tasks.md` and the `nestjs-conventions` or `web-conventions` skill.
- **Parallel group:** spawn one Agent per section with `isolation: "worktree"`, in the background, at most 3. Each gets: its tasks, the folders it owns, its AC ids, the skill to load, and "do not edit migrations, module wiring, package.json or the lockfile; report the change you need". Spawn the `test-engineer` for the slice's Must criteria in the same group.
- **Every parallel agent starts by checking its base:** its worktree must contain the feature branch's latest commit (`git merge-base --is-ancestor <feature-sha> HEAD`); if not, `git merge --ff-only <feature-branch>` before doing anything else. It then reads the change's specs, design and tasks. After it finishes, confirm its branch was based on the feature commit before merging.
- **After each wave:** merge the worktree branches into the feature branch, apply the reported shared-file changes, then run the scoped gate: `turbo run lint typecheck test --filter=...[<feature-sha-before-the-wave>]` (only the packages the wave changed and what depends on them; add `--concurrency=1` when a DB test runs). The wave is done only when it passes. The full cache-bypassed gate (`lint typecheck build` plus `test --force --concurrency=1`) runs once, before the criteria check and again before the PR draft, not after every wave. Tick `tasks.md`, set the STATUS.md row to In progress, and commit with a Conventional Commit.

## 3. Criteria check
Every Must acceptance criterion in scope has a passing test whose name contains its AC id (grep the test names, run the tests). List any that do not and stop. Should criteria are reported, not required. Also run the fresh-clone check (clone the branch, `pnpm install --frozen-lockfile`, lint, typecheck, test, build) from a short path such as `C:\wbc` on Windows; a deep path can exceed the 260-character limit and make Vitest fail to start.

## 4. Reviews, in fresh agents
Run in parallel, none in this session: `/spec-review`, the `rules-auditor` agent (`full` preset only), and `/code-review`. Blocking findings go back to a fix in this session, then the reviews rerun, up to 3 rounds, then stop and ask the user.

## 5. UI check
If the change touches `apps/backoffice`: run the committed Playwright specs if they exist; otherwise walk the slice's Must UI criteria with the user using the Playwright MCP, and record the result in `waves.md`.

## 6. Drift check
Compare `git diff main...HEAD` with the "Where to edit" table in `AGENTS.md`, `docs/architecture.md` and `docs/STATUS.md`. If folders, packages, scripts or the structure changed, print the proposed patch for each file. Do not edit `AGENTS.md` or `docs/adr/`; the user approves those.

## 7. Retro
Read the slice's lines in `docs/ai-evidence.md` and the review findings. For each thing that went wrong or surprised us, propose one rule change (to `AGENTS.md`, a skill or the config) in one line: what happened, which rule would have prevented it. The user approves or rejects each one.

## 8. Hand off
Set the STATUS.md rows to Done only if every Must criterion passes, otherwise In test. Check the definition of done in `docs/PLAN.md` item by item. Append the change's corrections and rejections to `docs/ai-evidence.md`. Draft the PR body from `.github/pull_request_template.md` and show it. Do not push, approve or merge.

## Ship state (after every wave and at every gate)
Rewrite `openspec/changes/<id>/ship-state.md` (committed with the wave) as plain `Key: value` lines: `Status:` (running, waiting-human, blocked or done), `Wave:` (number done, e.g. `2 of 5`), `Gates:` (each passed gate with its commit sha, e.g. `proposal APPROVE; wave 1 scoped gate @ 197f3bb`), `Open decisions:` (what the human must answer, or `none`), `Last result:` (one line). `/run-slices --status` reads exactly these keys.
