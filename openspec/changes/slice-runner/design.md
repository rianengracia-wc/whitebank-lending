# Design

## 1. What was checked on this machine
- `claude` (CLI) is installed; `claude -p` exists but is one-shot and non-interactive: it cannot stop at a gate and wait for an answer. Not tried end to end (it would spend a real session).
- `hc` (Herdr core 0.1.22) is installed, its server is running, and `hc run --bg claude` starts Claude Code in a terminal that stays alive; `hc attach`, `read`, `send`, `wait` exist. Not tried end to end either.
- Decision: sessions are interactive Claude Code, started by the human by pasting the printed command in a terminal, or through `hc run --bg claude` in the worktree. Reason: `/ship-change` has human gates, and `claude -p` cannot answer them. `hc` is the better route for several slices (sessions stay alive and can be attached to), but how `hc run` picks the working directory is unverified, so the script does not call it. Auto-launch comes later, after one `hc` run is proven by hand (tasks.md 4).

## 2. Per-slice state file
`openspec/changes/<id>/ship-state.md`, committed with each wave on the slice branch, as `Key: value` lines:
```
Status: running | waiting-human | blocked | done
Wave: 2 of 5
Gates: proposal APPROVE; wave 1 scoped gate @ 197f3bb; wave 2 scoped gate @ e42ef47
Open decisions: UI check gate
Last result: wave 2 merged, scoped gate green
```
`/ship-change` reads it first and resumes (it does not redo done waves; it checks the sha with `git log`). A fresh session starts from this file, not from a compacted summary.

## 3. Wrapper: `/run-slices <id> [<id>...]`
`node scripts/run-slices.mjs [--base <ref>] <id>...`: per id, `git worktree add C:\wbc\<id> -b feat/<id> <base>` (base default `develop`; S3 uses `--base` with S2's branch or merged develop) and prints `cd "C:\wbc\<id>" && claude "/ship-change <id>"`. `WBC_ROOT` overrides `C:\wbc`. `--status <id>...` prints `id | status | wave | open | last`. Gates stay with the human in each session; the wrapper reports and does not decide. A `.claude/commands/run-slices.md` that only calls the script can be added after the script is used.

## 4. Safe parallel slices
- Independence: a slice runs in parallel only if it builds on no unmerged code of another. S3 builds on S2 code, so it starts after S2 is merged (or on S2's branch once S2 is code-complete), never in parallel with S2's waves. S4 (docs, evidence) is independent and can run alongside.
- Shared-file owner: each slice's main session owns, on its own branch, `packages/core/src/shared/*`, migrations, `app.module.ts`, root config, the proxy allow-list and its own row in `docs/STATUS.md`. A parallel agent reports the change it needs (already the ship-change rule). Two parallel slices must not both edit one shared file; if both need to, the second waits for the first to merge.
- Migration timestamps: the last used is `1764000003000`. Reserve a block per slice: S3 `1764001000000` to `1764001999999`, S4 none, each later slice the next block of one million. Names stay unique per slice.
- Merge conflict: never resolve it inside a wave agent. Merge slice branches into `develop` one at a time, smallest first; after each, the next slice merges `develop` into its branch, fixes its own conflicts (a shared-file conflict goes to that file's owner) and reruns the scoped, then the full gate. Record it in `ship-state.md`.
- Gates per worktree: each worktree uses its own throwaway test database (`whitebank_test_<id>`, name containing `test`) so parallel DB tests do not collide.

## 5. Scoped gate (already in ship-change)
Per wave: `turbo run lint typecheck test --filter=...[<sha-before-wave>]`. The full cache-bypassed gate runs once before the criteria check and once before the PR draft.

## 6. Out of scope
Auto-launching sessions, `claude -p` headless runs, a Herdr template, merging or pushing, auto-answering gates, a scheduler, and editing AGENTS.md or ADRs.

## 7. Wording for AGENTS.md (approved by the human, applied)
AGENTS.md, Working process, add: "Several slices: `scripts/run-slices.mjs` prepares one worktree and session per slice; each slice resumes from `openspec/changes/<id>/ship-state.md`. Only independent slices run in parallel; see openspec/changes/slice-runner/design.md."
