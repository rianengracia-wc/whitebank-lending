No requirement or scenario changes, so there is no Scenario to test (design, decision 7); the acceptance test is that the existing tests pass unchanged in name and assertion. Move with `git mv`. Mapping: design, decision 2.

## 1. Baseline

- [x] 1.1 Run `pnpm install` in this worktree (no `node_modules` yet); use an own database and own ports for anything that listens, and stop only processes you started
- [x] 1.2 In `apps/backoffice` run `vitest run --reporter=json` and `vitest list`; save the file count (expect 39), the sorted list of full test names and the pass count outside the repo
- [x] 1.3 Run `typecheck`, `lint` and `build`; save the `next build` route table
- [x] 1.4 Re-run the import-graph script on the clean tree: 0 aliases, 0 unresolved (matches design)

## 2. Move and rewrite

- [x] 2.1 Create the folders and `git mv` every file in the design's move list (89 moves), renaming `ui.tsx` to `shared/primitives.tsx`; leave `lib/api.ts`, `resources.ts`, `queries.ts`, `providers.tsx`, `server.ts`, `proxy.ts`, `server.test.ts`, `format-guard.test.ts`, `test-support.tsx`, `vitest.setup.ts` and all config in place
- [x] 2.2 Rewrite the import specifiers with a script driven by the old-to-new map (287 lines in 80 files), covering `from`, `import()` and `vi.mock`; do not hand-edit
- [x] 2.3 Fix the one path string in `lib/shared/focus-ring.test.ts` (`join(__dirname, '..', '..', 'app', 'globals.css')`); do not move or edit anything in `app/` beyond import lines
- [x] 2.4 Check the 15 `app/**/page.tsx`, `app/layout.tsx` and `test-support.tsx` changed in import lines only

## 3. Verify no change

- [x] 3.1 Re-run the graph script: 0 unresolved, 0 aliases, no import from `components/shared` or `lib/shared` into a feature folder (test files excepted)
- [x] 3.2 Content check: for each moved file, text minus `import`/`from` lines equals the old text; only `focus-ring.test.ts` (one line) differs otherwise; `primitives.tsx` equals the old `ui.tsx` exactly
- [x] 3.3 `git diff --exit-code` on `proxy.ts`, `vercel.json`, `next.config.mjs`, `vitest.config.mts`, `app/api/**`, `server.test.ts`, `lib/server.ts`, `lib/queries.ts`, `lib/resources.ts`, `lib/api.ts`
- [x] 3.4 `vitest list` and `vitest run --reporter=json`: same 39 files, same sorted test names as 1.2, all passing (this also shows the default test glob finds the nested tests)
- [x] 3.5 `typecheck`, `lint`, `build` pass; the route table equals 1.3
- [x] 3.6 `git diff -M --stat` reads as renames plus the import edits; no file other than the listed ones changed

## 4. Walkthrough

- [x] 4.1 Against the real API with an own port and database, open each route once (login, applications, new application, a case, approvals, referrals, booking, booking failed, compliance, collections and a booked case, demo, reports, rulesets, unknown address) and confirm it renders; no layout check is needed because no screen changes

## 5. Docs and agent guides (same PR)

- [x] 5.1 `apps/backoffice/README.md`: the layering line names the new paths and the folder layout; its pointer to the web-conventions skill points to AGENTS.md
- [x] 5.2 `docs/architecture.md`: `lib/reports-model.ts` (two places) → `lib/reports/`, `lib/closure-form.ts` → `lib/case/`, `components/documents-panel.tsx` → `components/case/`, `lib/documents-model.ts` → `lib/case/`
- [x] 5.3 `docs/STATUS.md`: the moved test file names on the six rows (lines 31, 52, 55, 57, 61, 62) get their new paths
- [x] 5.4 `AGENTS.md`: add a "Frontend conventions" section (the body of web-conventions, with the `lib/<feature>/*.ts` wording) and an "API conventions" section (the body of nestjs-conventions, unchanged); add the placement rule and the folder layout from design decisions 1 and 2 to the frontend section; change process step 1 to point at those sections instead of loading a skill
- [x] 5.5 Check every rule in both skills appears in `AGENTS.md` (diff the bullets), then delete `.claude/skills/web-conventions` and `.claude/skills/nestjs-conventions`
- [x] 5.6 Update the mentions in `.claude/commands/ship-change.md` (lines 19-20) and `.claude/commands/plan-change.md` (line 26); grep the repo for `web-conventions` and `nestjs-conventions` and confirm only history is left (`docs/ai-evidence.md`, `openspec/changes/archive/**`, this change)
- [x] 5.7 Leave `openspec/changes/archive/**`, `.impeccable/**` and `openspec/slices.json` as they are
- [x] 5.8 PR description: open questions answered, sibling slices that must rebase, `specs` has no delta by design, skills folded into AGENTS.md
