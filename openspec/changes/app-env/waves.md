# Waves: app-env

Preset: light (no money, permissions or state machine; `/health` is unchanged and a test pins it to status fields, so the `rules-auditor` adds nothing).
Status: approved

Not a numbered slice: no row in `docs/PLAN.md`, no acceptance file, so there is no previous-slice gate and no `test-engineer` task. The Scenarios in `specs/` are the criteria and each has a test in its section. `PRODUCT.md`, `DESIGN.md` and `docs/ui-checks/layout-check.md` exist. All criteria are Must; nothing is droppable.

## Wave table

| Wave | Sections | Mode | Owner | Scenarios covered | Priority |
|---|---|---|---|---|---|
| 1 | 1.1 core config, 3b.1 `render.yaml` and `.env.example` | serial | main session | platform-health: production without `APP_ENV`, unknown value, local default | Must |
| 1b | baseline layout check (see below) | serial | main session | none (records existing failures) | Must |
| 2 | A: 3.1, 3.2 console. B: 3b.2, 3b.3, 3b.4 deploy scripts, check test, `vercel.json`. C: 2.1 health test | parallel, 3 agents | agents A, B, C; main merges | A: backoffice-shell (all 5). B: dev-deployment (all 5 except the MODIFIED s4b one, which has no test). C: platform-health "health still returns only status fields" | Must |
| 3 | 4.1, 4.2, 4.3 docs | serial | main session | dev-deployment "runbook explains how to add an environment" (test from 3b.4 goes green) | Must |
| 4 | 5.1, 5.1b, 5.2 verification, then `/ship-change` UI check | serial | main session | real build, real API walkthrough | Must |

`after:` links: wave 2 after wave 1 (agents merge `develop` plus the wave-1 commit first); section B's runbook test (3b.4) is written in wave 2 and fails until wave 3; wave 3 after wave 2.

## Sections

| Section | Folders it owns | Tests | after |
|---|---|---|---|
| 1.1 | `packages/core/src/config.ts`, `config.types.ts`, `config.spec.ts` | production without it and with `prod` fail naming `APP_ENV` and not the value; develop default | none |
| 3b.1 | `render.yaml`, `.env.example` (root config, main session only) | covered by 3b.2 | 1.1 |
| A (3.1, 3.2) | `apps/backoffice/lib/server.ts`, `lib/*.test.ts`, `app/layout.tsx`, `components/` (new label and `ConsoleEnvError`), `ui-theming.test.tsx`, `ui-session.test.tsx` | pure tests for `consoleEnvProblem`; layout renders the error text and the label on both branches; one test per caller of `apiBaseUrl` | wave 1 |
| B (3b.2, 3b.3, 3b.4) | `scripts/check-deploy-config.mjs`, `scripts/check-deploy-config.test.mjs`, `apps/backoffice/vercel.json` only | env-block cases, vercel filter, runbook text | wave 1 |
| C (2.1) | `apps/api/src/health/health.spec.ts` | `/health` keeps exactly `status` and `database` with `APP_ENV=staging`, up and down | wave 1 |
| 4.x | `docs/deployment.md`, `apps/api/README.md` | the 3b.4 test | wave 2 |

A owns everything under `apps/backoffice/` except `vercel.json`; B owns only that file there. No shared file is edited by an agent: `render.yaml`, `.env.example`, `package.json` and the lockfile stay with the main session.

## Existing tests and files this change affects

- `packages/core/src/config.spec.ts`: "defaults PORT to 3001 and reads the settings" uses `toEqual` on the whole config; it gains `appEnv: 'develop'`. The production-placeholder test (`NODE_ENV: production`, no `APP_ENV`) still matches `/JWT_SECRET/` because `failNaming` lists every bad setting; it keeps passing but now also names `APP_ENV`.
- `scripts/check-deploy-config.test.mjs`: fixtures `RENDER` and `ENV` become nested with `APP_ENV`; "the real `.env.example`, `render.yaml` and runbook pass together" fails until `render.yaml` and `.env.example` both carry `APP_ENV` (wave 1); the pinned-shape test (two `region:` lines in one region, `healthCheckPath`, `ipAllowList: []`, start command, `key: ALLOW_DEMO_SEED` then `value: "true"`) must keep passing under nesting; the vercel test `/VERCEL_GIT_COMMIT_REF.*develop/` keeps passing and gains `staging`.
- `apps/backoffice/ui-theming.test.tsx` (calls `RootLayout` directly) and `ui-session.test.tsx` (renders the shell): check they do not count elements, landmarks or text that the label adds; adjust only if they do.
- Tests that enumerate what we extend: `.env.example` settings are enumerated by `settingNames` and `render.yaml` keys by regex `key:\s*NAME`; a new `APP_ENV` line in one without the other fails the check. `health.spec.ts` H1, H2, H5 are untouched on purpose.
- Tests a fix invalidates: none.

## UI notes (section A)

- The label is shaped before the section starts (`/impeccable shape`, small, text only, no new screen, no new API route, so no proxy allow-list entry); it follows `web-conventions` (component renders, the value comes from `lib/server.ts` as a prop) and `DESIGN.md`.
- Wave 1b runs `docs/ui-checks/layout-check.md` once before section A edits the root layout, on `/login`, `/applications`, `/booking` and `/demo` (the layout wraps every page, these cover each shell and the sign-in page); existing failures are recorded here and fixed in section A only when they are in the shell itself. Own ports, own database, heavy lock (`C:/wbc/.heavy.lock`) for the browser steps.
- Vitest cannot start in a worktree path containing `.claude`: agent A runs lint and typecheck, writes its tests, reports "tests not run"; the main session runs `pnpm exec vitest run <files>` after the merge.
- Wave 4 includes `/impeccable critique`, the layout check at 375, 768, 1280, 1920 and 2560 px on the four routes above, and the real-API walkthrough with `APP_ENV` set, then production mode with each setting unset (task 5.1b: `next build` and `next start` on own ports).

## Shared files

Owner: the main session (`render.yaml`, `.env.example`, module wiring, `package.json`, lockfile, `docs/`).

## Merge rules

Each wave's narrow gate runs on this worktree only, with its own database (`DATABASE_URL=.../whitebank_test_app_env`). Merge `develop` before the PR. Rollout note for the PR body: set `APP_ENV` and `API_BASE_URL` in Vercel (Preview) before the console deploys, or it shows the error page.

## UI check result (ship-change step 5)

Ran: production `next build` with the settings unset (succeeds, no error page baked), `next start` with each combination (both set, staging, no `API_BASE_URL`, `APP_ENV=prod`): the sign-in page shows the label or the error naming the setting; signed in as paolo (loan officer) and rina (approver): the label appears twice (sidebar and phone header, one hidden by `lg`) with no `fixed` class; `scripts/smoke.mjs` passes F1, F2 and F6 through the production console and API on own ports and a fresh database. Two fresh-agent review rounds (spec and code): round 1 found the fixed label overlapping the sidebar user panel and a loose deploy-check regex, both fixed; round 2 has no blocking findings.

Not run: Playwright was not available in this session. So `/impeccable critique`, the layout check (`docs/ui-checks/layout-check.md`) at 375, 768, 1280, 1920 and 2560 px on `/login`, `/applications`, `/booking`, `/demo`, and the browser walkthrough did not run. The label's fit in the phone header (hamburger, wordmark, badge) is checked by reading the classes only.
