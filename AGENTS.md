# WhiteBank Lending - Agent Guide

## Source of truth
Specs in openspec/specs/** win over code. Read the relevant spec before
changing behavior. Non-trivial changes need openspec/changes/<id>/
(proposal, tasks, spec deltas) before any code is written.
Product requirements: WhiteBank Lending PRD.md (IDs: LND-<module>-<n>). The briefing material is confidential and kept outside the repo, in ../whitebank-lending-references/ (references/ and out-of-reference/). Derived summaries are in docs/.

## Where to edit
| Change | Location |
|---|---|
| API endpoint, module wiring | apps/api/ |
| Customer-facing web page | apps/web/ |
| Admin console (settings, users, roles) | apps/admin/ |
| Staff console (cases, approvals, booking) | apps/backoffice/ |
| Shared decorators, DTOs, guards, utils | packages/core/ |
| Port interfaces for external systems (bureaus, core banking) | packages/contracts/ |
| Feature modules and migrations | packages/base/ |
| Shared React components | packages/ui/ |
| CI workflow | .github/workflows/ |
| CI helper scripts and their tests | scripts/ |
| Deployment config and runbook | render.yaml (repo root), apps/backoffice/vercel.json, scripts/render-start.sh, scripts/smoke.mjs, docs/deployment.md |
| Root config (turbo, tsconfig base, eslint, env example) | repo root; owned by the main session, never by a parallel agent |

MVP scope: only apps/api and apps/backoffice (plus packages/) are built. apps/web and apps/admin stay empty; do not scaffold them. Plan and status: docs/PLAN.md, docs/ROADMAP.md, docs/STATUS.md.

## Working process
1. Read the spec and the module's code. For frontend work load the `web-conventions` skill first; for API work, `nestjs-conventions`.
2. Propose (/openspec-propose). Before a proposal cites an existing test or file as a constraint, read it and name it (find a test with a grep of its assertion, never from memory); a claim not read is marked unverified. A design opens the class or schema before it cites a field, and when it adds data beside an immutable record it greps every reader of that record and lists each one. Verify with the proposal-verifier agent. Plan the waves with /plan-change, run them with /ship-change.
3. Implement strictly per tasks.md. No drive-by refactors.
4. Every Scenario gets a test. Docs change in the same PR.
5. /spec-review, manual test, /code-review until each is clean.
6. Several slices: `scripts/run-slices.mjs` prepares one worktree and session per slice; each slice resumes from `openspec/changes/<id>/ship-state.md`. Only independent slices run in parallel; see openspec/changes/slice-runner/design.md.
7. Never apply tasks directly (no `/openspec-apply-change` on its own, even for a small change): run `/plan-change`, then `/ship-change`. The independent tests, the fresh-agent reviews and the UI check live in that flow.
8. Assumptions use a slice-scoped id, `A-S<slice>-<n>`, so parallel slices cannot collide.
9. Session hygiene: write files with the file tool, not shell heredocs (an apostrophe breaks them); never put `git reset` or `git rebase` in a background command (a stale one can rewrite a branch later); never stop a process you did not start.

## Non-negotiables
- Money uses decimal.js, never floats. Schedules and balances come from the core, never computed in lending code; in the MVP the core is simulated behind the contracts port (PRD P2, ADR-001).
- Config changes are versioned and maker-checker approved; in-flight applications keep their config version (PRD P1).
- External providers are reached only through the integration hub adapters in packages/contracts.
- Never log secrets, tokens or personal data.
- Frontend components only render. Data goes through `lib/queries.ts` and `lib/resources.ts`; screen logic lives in pure functions in `lib/`. No `fetch` in components.

## Commits and PRs
- Commits: Conventional Commits, e.g. feat(auth): add lockout
- PR title: Conventional Commits too, `type(scope): summary` (no ticket keys in this project); squash-merged into develop. Branches and flow: CONTRIBUTING.md.
- Agents never approve or merge.

## Output requirements
State the specs relied on, the change folder, the tasks done,
and any spec gaps found.
