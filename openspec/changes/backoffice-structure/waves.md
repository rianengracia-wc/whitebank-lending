# Waves: backoffice-structure

Preset: light (a file move and doc consolidation; no money, permissions, state machine or changed screen, so no rules-auditor and no UI critique).
Status: approved

Not a numbered slice: no PLAN.md row, no acceptance file, no contracts to freeze. Pre-flight slice-done checks do not apply. `PRODUCT.md` and `DESIGN.md` exist. There is no delta spec by design (design, decision 7).

| Wave | Sections | Mode | Owner | Scenarios | Priority |
|---|---|---|---|---|---|
| 1 | 1 Baseline, 2 Move and rewrite, 3 Verify no change | serial | main session | none (acceptance = same 39 test files and test names, same build and routes) | Must |
| 2 | 4 Walkthrough (one width per route), 5 Docs and agent guides | serial | main session | none | Must |

Why serial: a move cannot be split across worktrees without conflicts, and the docs depend on the final paths. No parallel agents, no `test-engineer` task (no new tests).

Shared-file owner: main session (moves, `AGENTS.md`, `.claude/commands/*`, docs).

Test notes:
- No existing test asserts a defect this change fixes. `focus-ring.test.ts` changes one path string; every other test changes only its import lines.
- Tests that enumerate what moves: `format-guard.test.ts` scans `components/` recursively, so it still covers the moved files; its expected list is unchanged. Vitest has no `include`, so the default glob finds nested tests (confirmed by `vitest list` before and after).
- Own port and own database for the walkthrough; stop only processes this session started.
- Merge `develop` before the PR; sibling worktrees `s5b`, `s8b`, `s10c` must rebase onto it.
