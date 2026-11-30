# Tasks

- [x] 1. Add the ship-state step and resume rule to `.claude/commands/ship-change.md`.
- [x] 2. Add `scripts/run-slices.mjs` (worktree and branch creation, printed session command, `--status`).
- [x] 3. Add `scripts/run-slices.test.mjs` for the pure functions (picked up by `node --test "scripts/*.test.mjs"` in CI).
- [x] 4. Try one session by hand with `hc run --bg claude` in a slice worktree and record the result here. Result (S3, 2026-11-29): `hc run --bg --name s3-hardening --cwd C:/wbc/s3-hardening --outlive-parent claude "<command>"` starts an interactive session in auto mode in the worktree and it works on its own; `hc read <name>` shows its screen and `hc attach <name>` joins it.
- [ ] 5. Add `.claude/commands/run-slices.md` once the script has been used on S3 and S4.
- [x] 6. Human decides the AGENTS.md wording in design.md section 7 (approved and applied).
- [x] 7. The runner starts at the step the slice is at (`propose` until proposal.md and tasks.md exist, `plan` until waves.md is `Status: approved`, then `ship`), takes `--scope <text>` for the proposal, and `--hc` starts the session through `hc` instead of printing the command. The first run missed that propose and plan come before ship.
- [x] 8. A slice plan, `openspec/slices.json` (id, `dependsOn`, optional `migrations` and `scope`), read by the runner: `--plan` shows each slice as merged (its change is archived on develop), running (it has a worktree), ready (every dependency merged) or blocked, `--ready` selects the ready ones, a blocked slice is refused unless `--force`. The file is the plan: edit it to add, reorder or re-scope slices.
- [x] 9. `--add <id> [--depends a,b] [--scope <text>] [--migrations <range>]` adds a slice to `openspec/slices.json`, and every run validates the plan (bad or duplicate id, unknown dependency, dependency loop), so a typo fails loudly and does not leave a slice blocked forever.
