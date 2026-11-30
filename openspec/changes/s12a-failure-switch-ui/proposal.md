## Why

The demo sets a failure (the core down at booking, the bureau down at a check) with `curl` against `PUT /dev/simulators/<name>`. That is fragile on stage and the Demo page says so ("the simulator switches are still used through the API"). The demo operator should press a button. Built as MVP scope (post-MVP slices count as MVP).

Ticket: none (this project uses no ticket keys). PRD requirement: none new; the switches are ADR-002 R3 and A40, built in S3. Acceptance criteria: `docs/acceptance/s12a-failure-switch-ui.md` (AC-S12A-01 to 13; Must: 01 to 05, 07, 08, 10, 11, 12).

## What Changes

- **A "Simulate a failure" section on the existing Demo page** (`/demo`, demo operator only): the state of the six switches from `GET /dev/simulators`, the buttons "Make the next booking fail (core outage for 3 calls)", "Make the next bureau check fail (bureau outage for 3 calls)" and "Clear all failures", and the Simulated label. When the API answers 403 (demo mode off) the section shows a notice and no button.
- **The BFF allow-list gains two routes: `GET dev/simulators` and `PUT dev/simulators/<name>`.** The brief said these entries already exist; they do not. Read `app/api/bff/[...path]/route.ts`: the GET list has only `dev/booked-loans`, the PUT list only `rulesets/<id>`; and `server.test.ts` AC-S3-33 asserts `dev/simulators` is refused. This is the one change outside the screen's own files, and it changes that one S3 assertion (design D1). The API routes themselves do exist (`packages/base/src/dev/dev.controller.ts`: `GET` and `PUT :name`, `@Roles('demo_operator')`, 403 when demo mode is off).
- **Supersedes part of assumption A40**, which says the demo operator "has no switch screen: the switches are used through the API". The role, route access and demo-mode rule of A40 stand; only that sentence changes, recorded as A-S12A-4 and amended in `docs/assumptions.md`. The acceptance file cites A40 as source for the rules, not for that sentence.
- Pure model in `lib/demo`, resources and query hooks, one component section; no new page, nav entry, API route, migration, rule, role or dependency.
- **Dropped whole:** the other modes, a custom call count, buttons for the other four switches, polling (acceptance file, Deferred).
- **Not changed:** F1, F2, F6, booking, retry, bureau, maker-checker. **BREAKING**: none.

## Capabilities

### Modified Capabilities
- `staff-workspace`: the Demo page gains the section (ADDED requirement); the AC-S3-33 navigation scenario that says the demo operator lands on a page saying the switches are used through the API is restated (MODIFIED).
- `access-control`: the console proxy lets the two simulator routes through (ADDED requirement); the API's own role and demo-mode rules are unchanged.

## Impact

- `apps/backoffice`: `lib/demo/demo-model.ts` (+ test), `lib/resources.ts`, `lib/queries.ts`, `components/demo/demo-screen.tsx` (+ `demo-screens.test.tsx`), `app/api/bff/[...path]/route.ts`, `server.test.ts`, `test-support.tsx` (a `mockApi` default for `GET /dev/simulators`).
- Nothing under `apps/api`, `packages/`, migrations or any `package.json`.
- Tests affected (read, see design.md): `server.test.ts` AC-S3-33 (changed), `components/demo/demo-screens.test.tsx` (AC-S8B-16: the page makes one more request; its demo-mode-off test looks for a single alert).
- Docs in the same PR, last, after merging `origin/develop`: `docs/assumptions.md` (A-S12A-1 to 3), `docs/deferrals.md`, `docs/demo-script.md` section 4, `docs/flows.md` section 6, `docs/STATUS.md` row and counts, `docs/architecture.md`, `docs/PLAN.md` row, `docs/ai-evidence.md` row. `docs/demo-script.md` and `docs/flows.md` do not exist on this branch (they arrive with PR 43; design D7). No change to AGENTS.md, `docs/adr`, `openspec/config.yaml`.
