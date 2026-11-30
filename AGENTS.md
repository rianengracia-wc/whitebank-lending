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
1. Read the spec and the module's code. For frontend work follow "Frontend conventions" below; for API work, "API conventions".
2. Propose (/openspec-propose). Before a proposal cites an existing test or file as a constraint, read it and name it (find a test with a grep of its assertion, never from memory); a claim not read is marked unverified. A design opens the class or schema before it cites a field, and when it adds data beside an immutable record it greps every reader of that record and lists each one. Verify with the proposal-verifier agent. Plan the waves with /plan-change, run them with /ship-change.
3. Implement strictly per tasks.md. No drive-by refactors.
4. Every Scenario gets a test. Docs change in the same PR.
5. /spec-review, manual test, /code-review until each is clean.
6. Several slices: `scripts/run-slices.mjs` prepares one worktree and session per slice; each slice resumes from `openspec/changes/<id>/ship-state.md`. Only independent slices run in parallel; see openspec/changes/slice-runner/design.md.
7. Never apply tasks directly (no `/openspec-apply-change` on its own, even for a small change): run `/plan-change`, then `/ship-change`. The independent tests, the fresh-agent reviews and the UI check live in that flow.
8. Assumptions use a slice-scoped id, `A-S<slice>-<n>`, so parallel slices cannot collide.
9. Session hygiene: write files with the file tool, not shell heredocs (an apostrophe breaks them); never put `git reset` or `git rebase` in a background command (a stale one can rewrite a branch later); never stop a process you did not start.
10. A number a plan, spec or acceptance file states about behaviour (attempts, rows, totals) is copied from the test or code that produces it, never worked out by hand, and a failure mode that changes it is named (a malformed reply is not retried, so a failed retry does not always add 3 attempts).
11. A UI agent commits its failing test before the code it covers (two commits, test first), so the order can be checked in `git log`; a test written after the code proves nothing.
12. A change to who may do an action lists every place that decides it before the proposal is verified: `ROLE_ACTIONS` in `packages/core/src/shared/roles.ts` (what `can` and the console read), the `@Roles(...)` decorator on each controller route (what `RolesGuard` enforces; it does not read `ROLE_ACTIONS`), role checks inside services, the console nav (`lib/shared/nav.ts`) and page guards (`requireAction` in `app/**/page.tsx`), and every test that asserts an exact role table (grep `ROLE_ACTIONS` in `apps/api/src/acceptance`).

## Non-negotiables
- Money uses decimal.js, never floats. Schedules and balances come from the core, never computed in lending code; in the MVP the core is simulated behind the contracts port (PRD P2, ADR-001).
- Config changes are versioned and maker-checker approved; in-flight applications keep their config version (PRD P1).
- External providers are reached only through the integration hub adapters in packages/contracts.
- Never log secrets, tokens or personal data.
- Frontend components only render. Data goes through `lib/queries.ts` and `lib/resources.ts`; screen logic lives in pure functions in `lib/`. No `fetch` in components.

## Frontend conventions (apps/backoffice, packages/ui)
- **Stack:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui on Radix, react-hook-form with Zod. Shared components live in `packages/ui`; screens in `apps/backoffice`. `apps/web` and `apps/admin` stay empty.
- **Where files go in `apps/backoffice`:** a component used by one feature lives in that feature's folder under `components/` (one folder per route: `applications`, `approvals`, `booking`, `booking-failed`, `collections`, `compliance`, `demo`, `login`, `referrals`, `reports`, `rulesets`; the case page and the panels `case-view` composes are `components/case`). Used by two or more features: `components/shared` (the primitives in `primitives.tsx`, `staff-shell`, `case-actions`, the console env components). Used by more than one app: `packages/ui`. Pure models and forms live in `lib/<feature>` named for their domain; `lib/shared` holds what shared code needs (session, tenant, user context, status, nav, `case-model`). `lib/api.ts`, `lib/resources.ts`, `lib/queries.ts`, `lib/providers.tsx` and `lib/server.ts` stay at the `lib` root. Non-test code in a `shared` folder never imports from a feature folder. A test sits beside the code it mainly covers; `test-support.tsx` and `vitest.setup.ts` stay at the app root.
- **Layers in `apps/backoffice` (follow them for every new screen):** components render only; hooks hold state and data; pure functions decide and word things; one typed module owns the API calls.
  - `lib/resources.ts`: one typed function per API call. Components and hooks never write an endpoint path or call `fetch`. A new route also needs an entry in the proxy allow-list (`app/api/bff/[...path]/route.ts`), or the screen gets a 404.
  - `lib/queries.ts`: TanStack Query hooks over the resources (`useApplications`, `useCase`, mutations that invalidate the `applications` key). Use them for every read and write; no `useEffect` fetching, no hand-rolled loading state. The provider is in `app/layout.tsx` (`lib/providers.tsx`) and the cache is cleared on sign-out.
  - `lib/<feature>/*.ts` (pure, no React): what a screen decides or says: which action fits a status and role (`lib/shared/case-model.ts`), wording, status tone (`lib/shared/status.ts`), form schema and mapping (`lib/applications/application-form.ts`). Unit-test these (Vitest, no rendering). If a component has an `if` that decides what to say or do, it belongs here.
  - Components: JSX, classes and the trivial show or hide. They take data from a hook and text from a pure function.
  - Test a component only for what it renders from given data and for its role-based display; test the logic where it lives. Component tests use `renderAs` (it provides a fresh query cache); mock the network with `mockApi`.
  - `pnpm dev` watch-builds the shared packages. The apps import `packages/*` from `dist`.
- **Build against the contract:** use the API's OpenAPI document and DTO types. Do not start a screen before its API contract is frozen.
- **Money is display only.** The API sends decimal strings. Show them with the shared formatter in `packages/ui`. Never `parseFloat`, `Number()` or do arithmetic on money in the UI; a schedule or total comes from the API.
- **Roles:** hiding actions by role is cosmetic. The API enforces permissions (ADR-003). Navigation and actions follow the role, and a 403 from the API is shown as a readable message.
- **Outcomes:** plain status (Approved, Referred, Declined, Pending booking, Booked), the reason codes, and a confirmation step before consequential actions (submit, approve, book). Show RFC 9457 `detail` text for errors. Simulated results carry their label.
- **Responsive:** every screen usable at phone and desktop widths with no horizontal scroll or hidden actions. A screen is judged at 375, 768, 1280, 1920 and 2560 px, not only the two the criteria name.
- **Layout (basic rules, never skip):**
  - The shell (`packages/ui` `AppShell`) gives every screen one content column: fluid up to 1600 px, then centred. A screen never sets its own narrow `max-w` cap and never left-aligns itself inside a wide area.
  - Lists, queues and cases fill that column. A case uses two columns from `xl`. A form page is a white card in a centred column (up to 1024 px), fields in two columns from `sm`, consents and actions full width, and a side panel from `xl`.
  - The page header and the content below it share one width and right edge.
  - No browser-default controls: use `Select`, `inputClass` and `Button`. A select has a drawn chevron; a fieldset has no border (use a `hr`).
  - Interaction basics, on every control: a pointer cursor on anything clickable (the base rule in `globals.css` does it; Tailwind 4 removed it), `not-allowed` when disabled, a hover state, the one amber focus ring, a 44 px target, and a visible disabled state. Never ship a control without them.
  - Run `docs/ui-checks/layout-check.md` for every screen you add or change; it must report no failures.
- **Proxy routes:** a route a screen calls needs its entry in the BFF allow-list (`app/api/bff/[...path]/route.ts`) and a case in `server.test.ts`, in the same task as the screen. Mocked UI tests cannot see a missing entry; the real-API walkthrough can.
- **A new request on an existing page** must degrade without an alert when it fails or is not mocked, or its route goes into the shared `mockApi` default in the same task. A new fetch that adds an alert to a page breaks the existing tests that count alerts.
- **Design:** use the `impeccable` skill to shape, critique and polish screens. Restrained, banking-appropriate; no decoration for its own sake.
- **Tests:** Vitest. Mostly unit tests (Zod schemas, status mapping, money formatter), a few component tests (role-based rendering, outcome and reason-code display). Name tests with their AC id. Playwright specs for F1 and F2 only if time allows.

## API conventions (apps/api, packages/base, packages/core, packages/contracts)
- **Placement:** feature modules and migrations in `packages/base`; DTOs, guards, decorators in `packages/core`; port interfaces in `packages/contracts`; module wiring and bootstrap in `apps/api`. One folder per PRD module (PLT, INT, IH, DEC, WF, BKG).
- **Ports:** external systems (bureau, KYC/AML, core, disbursement) are reached only through a port in `packages/contracts`. The simulated adapter is labelled, deterministic, and has failure switches (ADR-002).
- **Validation:** class-validator DTOs on every input. Errors are RFC 9457 `application/problem+json` with a readable `detail`.
- **Auth:** JWT guard then role guard on every route (ADR-003). Business rules (authority limit, state check, maker is not checker, override reason) live in the service, inside the transaction. Never rely on the UI.
- **Money:** `decimal.js` in code, `NUMERIC(18,2)` in the database, decimal strings in JSON. No `number`, `parseFloat` or `toFixed` on amounts (ADR-001).
- **Booking:** idempotency key, unique constraints, row lock in one transaction (ADR-004).
- **History and decisions:** append-only; no update or delete route or repository method (ADR-005).
- **Persistence:** TypeORM on PostgreSQL; database names are snake_case: plural table names, snake_case columns (`tenant_id`, `created_at`), and migration files named `<timestamp>_<snake_case_name>.ts` (the class inside is `<PascalName><timestamp>`, which TypeORM requires); every table carries `tenant_id` (A14). Migrations are owned by the main session, not by parallel agents.
- **Logging:** never log secrets, tokens or personal data.
- **Tests:** Jest. Name each test with its AC id from `docs/acceptance/`. Success, invalid and unauthorized for every criterion. A test that needs an environment variable (for example `DATABASE_URL`) must have it listed under turbo's `env` for the `test` task (not `passThroughEnv`, which stays out of the cache hash and lets a skipped run be replayed as a pass), and must fail, not skip, when `CI` is `true` and the variable is missing. Database test suites reset and reseed a shared database, so test tasks must not run in parallel across packages: run them with `turbo ... test --concurrency=1` (the root `pnpm test` already does); parallel agents each use their own database.
- **Timeouts in tests:** the per-call timeout of a port (`PORT_TIMEOUT_MS`) must be longer than a healthy call in the same test setup. A timeout does not cancel work already running, so a too-short test value abandons a working call mid-write and the retry then reads a half-written result; only a switched failure mode should time out.
- **Test data:** tests create rule sets through one test-support helper, never by inserting into `ruleset_versions` directly: the version in force is chosen by its status and effective time (s9a), so a hand-written row is silently ignored. A fixture helper such as `createApplicationInStatus` accepts only the statuses it can build; add a status to its type together with the data for it.
- **Canary tests:** a test that guards a shared list (migrations, roles and actions, simulator switches, the route list) must not freeze a length or an exact set that other slices extend. Count migrations with `ds.migrations.length` and assert that your own entries are present. The one exact-list canary (the route list) is updated in the task that adds the route.
- **Shared wiring files:** edit module lists and config with exact, reviewed edits, never a pattern-based bulk replacement; check the result for duplicates.
- **Swagger:** decorate controllers so the OpenAPI document is the contract the UI builds against.

## Commits and PRs
- Commits: Conventional Commits, e.g. feat(auth): add lockout
- PR title: Conventional Commits too, `type(scope): summary` (no ticket keys in this project); squash-merged into develop. Branches and flow: CONTRIBUTING.md.
- Agents never approve or merge.

## Output requirements
State the specs relied on, the change folder, the tasks done,
and any spec gaps found.
