# Waves: s0-skeleton

Status: approved
Slice: S0 (`docs/PLAN.md`). Branch: `feat/s0-skeleton`. Preset: `light`. S0 adds no money, no permissions logic beyond the open `GET /health` probe (ADR-003 R1 exemption) and no state machine, so the `rules-auditor` review is skipped; `/spec-review` and `/code-review` still run.
Criteria: S0 has no acceptance file; its criteria are the 25 scenarios in `specs/` (H1 to H11, B1 to B5, D1 to D9) and the Partial rows `LND-NFR-012` and `LND-NFR-016`. Every scenario is Must; nothing in S0 is Should.
Shared-file owner: main session (root `package.json`, lockfile, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `eslint.config.mjs`, `.env.example`, root `README.md`, `docs/`). Parallel agents commit only inside their own folders and never commit `pnpm-lock.yaml`.
Test-engineer: not used in S0. There is no acceptance file to work from, and the tests are written inside each group from the specs. It starts in S1.

| Wave | Group (tasks.md) | Mode | Owner | Folders | Covers | After | Priority |
|---|---|---|---|---|---|---|---|
| 1 | 1 Workspace foundation (1.1 to 1.5) | serial | main session | root files, all manifests, `docs/ai-evidence.md` | NFR-016 | none | Must |
| 2 | 2 platform-health (2.1 to 2.6) | parallel | agent A (worktree) | `apps/api`, `packages/core`, `packages/base` | H1 to H11, D8, D9, NFR-012 | wave 1 | Must |
| 2 | 3 backoffice-shell (3.1 to 3.5) | parallel | agent B (worktree) | `apps/backoffice`, `packages/ui` | B1 to B5 | wave 1 | Must |
| 2 | 4 delivery-pipeline CI (4.1, 4.2) | parallel | agent C (worktree) | `.github/workflows`, `scripts` | D3 to D7 (logic and workflow) | wave 1 | Must |
| 3 | 5 Integration (5.1 to 5.6) | serial | main session | merged tree, GitHub | D1 to D7, B3, B4 | wave 2 merged | Must; 5.4 and 5.5 droppable |

## Wave notes

**Wave 1 gate:** group 1 is committed and `pnpm install`, `pnpm lint` and `pnpm build` pass before any agent starts. Task 1.5 decides whether TypeScript stays at 7 or is pinned to 5.x; agents are started only after that.

**Wave 2:** three agents at once, the cap. The folders are disjoint and there is no `after:` link between them. Each agent loads `nestjs-conventions` (A) or `web-conventions` (B); C has no skill. Each reports the shared-file change it needs (for example a root script) instead of editing it. After merging, the main session regenerates the lockfile and runs `pnpm lint`, `pnpm test`, `pnpm build`.

**Wave 3:**
- 5.1 and 5.2 run locally.
- 5.3 to 5.5 need a push and pull requests on GitHub. The main session pauses and asks you before pushing the branch or opening any throwaway pull request.
- 5.4 and 5.5 (the throwaway pull requests for D4 to D6) are droppable if time is short: D5 and D6 are still covered by the `ci-scope` tests in task 4.1, and D4 is then recorded as not observed on GitHub.
- B3 and B4 (phone and desktop widths) are checked here with the Playwright MCP, and the result is recorded in this file.

## Recorded results

(Filled in by `/ship-change`: wave outcomes, the Playwright width check, CI observations.)
