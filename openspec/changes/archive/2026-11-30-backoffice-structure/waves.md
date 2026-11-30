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

## Result (ship-change)
- Wave 1: 89 files moved, 287 import lines rewritten. 39 test files / 427 tests, names identical to the baseline; typecheck, lint, build clean; unchanged-file diff empty; no shared-to-feature import in non-test code.
- Wave 2: AGENTS.md absorbed both convention skills (bullets diffed, none missing); skills deleted; README, architecture.md, STATUS.md, ship-change.md, plan-change.md updated.
- Reviews (fresh agents): spec-review and code-review, no blocking findings.
- Real-API check (own DB `whitebank_test_backoffice_structure`, ports 3871/3872, dropped and stopped afterwards): scripts/smoke.mjs F1/F2/F6 all ok; every page returned 200 for each of six roles; 3 case pages 200; unknown address 404. Playwright MCP was not available (connection timed out), so no browser critique, layout check or console-error check was run; no screen changed.
- Not done: baseline typecheck/lint/build before the move (only the tests); `/impeccable critique` and layout check (no screen changes).
