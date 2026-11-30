---
name: plan-change
description: "User-invoked only. Do NOT auto-invoke. Plans one OpenSpec change (a slice) into waves: what is serial, what can run in parallel worktrees, in what priority. Writes openspec/changes/<id>/waves.md for the user to approve. Dispatches nothing and writes no code."
---

# plan-change

Input: a slice id (S0 to S3) and its change id under `openspec/changes/<id>/`.
Planning is separate from running: this only writes `waves.md`. `/ship-change` executes it.

## 1. Pre-flight
- The change folder exists with proposal, specs and tasks. If not, stop: run `/openspec-propose` first.
- The previous slice is Done in `docs/STATUS.md` (its definition of done in `docs/PLAN.md`). If not, stop and say which rows are open.
- If the change touches `apps/backoffice` or `packages/ui`: `PRODUCT.md` and `DESIGN.md` exist. If not, stop and say to run `/impeccable init` and `/impeccable document` first (with the user). The design is settled before screens are built.

## 2. Read
`docs/PLAN.md` (the slice row), `docs/ROADMAP.md` (the slice's requirements), the slice's `docs/acceptance/*.md`, `docs/architecture.md`, `docs/assumptions.md`, `docs/adr/`, and the change's `tasks.md`.

## 3. Build the waves
- **Wave 1 is always serial, in the main session: the contracts freeze.** DTOs, port interfaces in `packages/contracts`, the OpenAPI skeleton, the data model and the first migration. Nothing runs in parallel before this is committed.
- **Later waves** come from the `tasks.md` sections (one per module). For each section record: module, folders it owns, AC ids it covers, tests, and `after:` (the sections it depends on).
- **Parallel group** = sections with disjoint folders and no `after:` link between them. Cap 3 agents at a time.
- **Shared files belong to the main session:** migrations, module wiring, `package.json`, the lockfile. A parallel agent reports the change it needs instead of editing them.
- **Seed data:** new seed data is a new tracked seeder appended last to the list. The section updates the seeder names and counts in `seed.spec.ts` in the same task, and nothing seeds outside the tracker.
- A `test-engineer` task for the slice's Must criteria runs in parallel with the implementers, working from the acceptance file and the contracts, never from the implementation. Where a test must assert a stored field (outcome, band, reason codes), the acceptance file or spec names its exact value; if it does not, fix the criterion first instead of letting the test guess.
- **UI sections:** a screen is shaped (`/impeccable shape`) before its section starts, and the layout check (`docs/ui-checks/layout-check.md`) runs once on every existing page the section changes before the section edits it, so an older failure is fixed in the plan instead of found in the last wave. The section lists the API routes it calls (each needs a proxy allow-list entry) and follows the frontend layers in the "Frontend conventions" section of `AGENTS.md`. A form screen is shaped as a card with a side panel, never a bare stack of fields; a dropdown uses the shared `Select`. The last wave includes the `/impeccable critique`, the layout check and the real-API walkthrough that `/ship-change` runs.
- **Tests a fix invalidates:** when a Must fix makes an existing test's expectation wrong (a test that asserted the defect), name that test in the wave table and say how it changes, so the merge does not stall on it.
- **Tests that enumerate what you extend:** when a change adds to existing output (a screen section, a route, an enum or code list), grep the tests that count or list it (heading lists, route lists, allow-lists, code catalogues) and name each one in the wave table with how it changes, so the merge does not stall on it.
- **Priority:** Must criteria first. Should criteria go in the last wave and are marked droppable.
- **Process preset:** `full` if the change touches money, permissions or a state machine (adds the `rules-auditor` review); `light` if it is UI only.

## 4. Write and confirm
Write `openspec/changes/<id>/waves.md`: preset, a wave table (wave, sections, serial or parallel, owner, AC ids, Must or Should), the shared-file owner, and `Status: draft`. Show it, then ask the user with `AskUserQuestion` to approve or adjust. On approval set `Status: approved`. Tell the user to run `/ship-change <id>`.
