## Why

`apps/backoffice` has grown by slice and the folders show it: `components/` holds 31 flat files, `lib/` holds 46 (19 of them tests), and 19 screen test files sit at the app root beside `proxy.ts` and the config. Most components are used by one route or by `case-view`, so a reader cannot tell from the tree which files belong together or which are shared. Parallel slices keep adding to the same flat folders, which makes merges noisier. This change moves files to a feature-first layout so that where a file lives says who uses it. It changes no behaviour.

No ticket key (this project uses none) and no `LND-*` requirement is touched.

## What Changes

- Move the 31 components into `components/shared`, `components/case` and one folder per route (`applications`, `approvals`, `booking`, `booking-failed`, `collections`, `compliance`, `demo`, `login`, `referrals`, `reports`, `rulesets`).
- Move the models, forms and contexts in `lib/` into `lib/<feature>` and `lib/shared`. `lib/api.ts`, `lib/resources.ts`, `lib/queries.ts`, `lib/providers.tsx` and `lib/server.ts` stay where they are (see design, decision 3).
- Move each screen test next to the component it mainly covers, and each `lib` test next to its module.
- Rename `components/ui.tsx` to `components/shared/primitives.tsx` (design, decision 5).
- Rewrite the import specifiers that the moves break (287 lines in 80 files, counted from the graph in the design).
- Update the docs that name moved paths (`apps/backoffice/README.md`, `docs/architecture.md`, `docs/STATUS.md`) in the same PR.
- Fold the two convention skills into `AGENTS.md` (they are rules that always apply, not workflows): `web-conventions` becomes a "Frontend conventions" section, `nestjs-conventions` an "API conventions" section, with the backoffice placement rule and folder layout added to the first. Delete `.claude/skills/web-conventions` and `.claude/skills/nestjs-conventions`, and update every reference to them (`AGENTS.md` process step 1, `.claude/commands/ship-change.md`, `.claude/commands/plan-change.md`, `apps/backoffice/README.md`). The rules themselves are copied as written, with no wording changes beyond the paths the move changes.
- **Not changed:** the BFF allow-list and `app/api/**` routes, `proxy.ts`, `vercel.json`, `next.config.mjs`, `vitest.config.mts`, every route URL, every rendered output, every test title and assertion.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
None. No requirement or scenario changes, so no delta spec is written (design, decision 7). `staff-workspace` and `backoffice-shell` are read and remain true unchanged; their behaviour is the acceptance test for this change.

## Impact

- Code: `apps/backoffice/components/**`, `lib/**`, root-level `*.test.tsx`, `app/layout.tsx`, the 15 `app/**/page.tsx` files and `test-support.tsx` (import lines only).
- Docs and agent guides: `AGENTS.md`, `apps/backoffice/README.md`, `docs/architecture.md`, `docs/STATUS.md`, `.claude/commands/ship-change.md`, `.claude/commands/plan-change.md`; deleted: the two convention skills.
- Packages and API: none. No dependency, schema or contract changes.
- Open work: sibling worktrees `s5b-ocr-mismatch`, `s8b-booked-loans-collections` and `s10c-portfolio-reports` carry branches that touch `apps/backoffice`; they will conflict on moved files (design, risks).
