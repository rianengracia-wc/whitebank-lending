## Why

The staff sign-in screen is bland: a bare form with a "Demo users" block that prints all ten users at once, and a DEVELOP badge above the form that belongs to the signed-in console, not to the first thing a reviewer sees. Reviewers sign in as each role within minutes, so picking a role should be quick and the screen should look like a bank's.

## What Changes

- Redesign `apps/backoffice/components/login/login-form.tsx` into a restrained banking layout: brand mark and product name, a short welcome, one white card (shape brief and decisions in design.md, using `DESIGN.md` and `PRODUCT.md`).
- Replace the all-at-once demo user list with a **role dropdown** built on the shared `Select` (`components/shared/primitives.tsx`) that is the only identity control: there is no User name field. The option picked is the account that signs in (its username is the option value); the password stays typed and the screen states the demo password `Demo#2026` once. Signing in with no role shows a short message.
- New pure module `lib/login/` holds the demo users as data and the error wording by status. The component only renders.
- Remove the environment label (the DEVELOP badge) from the sign-in screen only; the signed-in shell keeps it. This changes a scenario of the `backoffice-shell` spec (archived change `app-env`), so a spec delta says so.
- A 429 from the sign-in route gets its own wait-and-retry message (today it falls under the generic "not available" text; assumption A-S13a-1). 401, 422, other statuses, the redirect of a signed-in user away from `/login` and the fail-fast console error page stay as they are.
- Docs in the same PR, written last after merging `origin/develop`: STATUS row and counts, `architecture.md`, `PLAN.md`, `ai-evidence.md`, `demo-script.md` if its sign-in wording changes, and the `openspec/slices.json` entry.

Not changed: the API, `packages/contracts`, the BFF allow-list, migrations, F1, F2 and F6 behaviour, `AGENTS.md`, `docs/adr`, `openspec/config.yaml`. `apps/web` and `apps/admin` stay empty.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `staff-workspace`: the requirement "Staff sign in with demo credentials" (the screen lists the demo credentials) becomes a role dropdown that is the only identity control (no User name field); the sign-in failure message gains a 429 scenario.
- `backoffice-shell`: the requirement "The console shows which environment it is" no longer includes the sign-in page; the scenario "Label on the sign-in page" is replaced by "No label on the sign-in page". The delta also adds a scenario "The error page is unchanged", which the main spec does not have (its production requirement already covers it); it is kept to pin that the fail-fast page still shows no label.

## Impact

- Code: `apps/backoffice/components/login/login-form.tsx`, new `apps/backoffice/lib/login/*` (+ tests), `apps/backoffice/app/layout.tsx` (the signed-out branch drops `EnvLabel`), tests `lib/shared/env-config.test.tsx` and `components/shared/ui-session.test.tsx`.
- Specs: two deltas under `specs/`. Acceptance: `docs/acceptance/s13a-login-redesign.md` (AC-LGN-01 to 15).
- Read before citing (the proposal-verifier can re-check): `openspec/specs/backoffice-shell/spec.md` and the archived `2026-11-30-app-env/specs/backoffice-shell/spec.md` (same requirement text, so the delta modifies the main spec's wording); `openspec/specs/staff-workspace/spec.md` (the two sign-in requirements); `env-config.test.tsx`: "shows the label on the sign-in branch" changes to assert no label, "puts the label in the layout flow, never as a fixed overlay on the shell" loops over signed-in and signed-out and narrows to the signed-in branch (the signed-out page has no label to check), and the two-label count for the signed-in shell stays; `ui-session.test.tsx`: "lists the demo credentials and has exactly one h1" reads `ella` from the old list and changes. The seed users (`packages/base/src/seed-data.ts`) are ten, including carlos and jun; `homeFor` (`lib/server.ts`) covers all ten roles. PR 43 is already in this branch's base (it is the head commit of `origin/develop` at planning time), so its carlos and jun entries are already in `DEMO_USERS`; this is re-checked after the final merge of `origin/develop`.
