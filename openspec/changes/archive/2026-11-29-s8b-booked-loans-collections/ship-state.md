Status: done
Wave: 5 of 5
Gates: proposal APPROVE (second pass); wave 1 narrow gate @ 11f52cf; wave 2 merged; wave 3 independent tests pass; F1, F2, S3, auth acceptance 323 pass unedited; rules-auditor and spec and code review no blocking code defects; UI check accepted by the product owner; archived; develop merged @ dba85c6
Open decisions: the user pushes and opens the one PR (nothing is pushed)
Last result: s8b archived, main specs synced (27 of 27 valid), STATUS rows Done, develop merged, tree clean
Retro proposals: approved by the product owner as general rules and applied (AGENTS.md working process 2, .claude/commands/ship-change.md, .claude/commands/plan-change.md):
- Working process 2: find a test cited as a constraint with a grep of its assertion, never from memory (the first proposal named the wrong files and was rejected).
- ship-change: brief worktree agents to run `pnpm install --frozen-lockfile --offline` and build `dist` for core, contracts and base before jest.
- plan-change: when a slice changes a page, run the layout check on it at planning time, so an older slice's failure (the S8a bucket tiles under 240 px) shows up early.
- ship-change step 5: keep Playwright helper scripts under `.playwright-mcp/` in the repo; the tool refuses files outside it.
Risk tested: a database already migrated through 1764013 applies the lower-numbered 1764010 on the next migrate run (database whitebank_test_s8b_mig, tables and columns present).
