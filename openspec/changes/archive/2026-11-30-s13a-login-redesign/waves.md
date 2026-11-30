# Waves: s13a-login-redesign

Preset: light (console only: no money, no permission rule, no state machine, no API; the `rules-auditor` adds nothing).
Status: approved

Pre-flight read: the change has proposal, design, specs and tasks; `PRODUCT.md`, `DESIGN.md` and `docs/ui-checks/layout-check.md` exist. This is an extra slice (S13a), not a numbered one: its `docs/PLAN.md` and `docs/STATUS.md` rows are written in the last wave, and the S6c, S9c and S10c rows above it are Done, so no earlier row is open. The screen was shaped before this plan (`design.md` D1, revised once after review to a split layout with a role dropdown and a typed password, no User name field). Criteria: `docs/acceptance/s13a-login-redesign.md` (AC-LGN-01 to 15, all Must except AC-LGN-12 and 14, which are Should).

Nothing is parallel: the slice is one screen, one pure module and two small test edits, and AGENTS.md rule 11 wants each test committed before the code it covers. A second agent would only wait on the first.

## Wave table

| Wave | Sections | Mode | Owner | AC ids | Priority |
|---|---|---|---|---|---|
| 1 | Baseline: run the layout check on the current `/login` (five widths) and save the result; confirm no API, contract, allow-list or migration file is in scope (`git diff --stat` stays inside `apps/backoffice` and docs). No contracts freeze: there is no DTO, port or migration. The module interfaces are fixed in tasks 2.1 and 2.2 (`DEMO_USERS`, `DEMO_PASSWORD`, `optionLabel`, `signInMessage`, `MISSING_ROLE_MESSAGE`). | serial | main session | AC-LGN-15 | Must |
| 2 | Tasks 1.1 to 1.6: the failing tests, written from the acceptance file and the interfaces above, never from the implementation; committed alone | serial | `test-engineer` | AC-LGN-01 to 08, 10, 11, 12, 14 | Must (12 and 14 Should) |
| 3 | Tasks 2.1, 2.2, 3.1, 3.2, 3.3: `lib/login/*`, the rewritten `login-form.tsx`, the `layout.tsx` signed-out branch. Folders owned: `apps/backoffice/lib/login`, `apps/backoffice/components/login`, `apps/backoffice/app/layout.tsx`. Commits after the tests (two commits, test first) | serial | one UI agent in a worktree, then merged by the main session | AC-LGN-01 to 08, 10, 11, 12 | Must |
| 4 | Tasks 4.1 to 4.5: full backoffice test, typecheck, lint; real API on this slice's own ports and database, sign in as the ten users by picking the role; layout check at 375, 768, 1280, 1920 and 2560 px; `impeccable critique` then one `polish`; keyboard pass | serial | main session (needs the running app and the browser) | AC-LGN-09, 13, 14, 15 | Must (14 Should, droppable) |
| 5 | Tasks 5.1 to 5.7: merge `origin/develop` (no rebase), re-check carlos and jun and `slices.json`, then the docs and `openspec/slices.json`; `/spec-review`, `/code-review` | serial | main session | n/a | Must |

Shared-file owner: the main session owns `apps/backoffice/app/layout.tsx` wiring review, `openspec/slices.json`, every file under `docs/` and the root config. The UI agent edits only its three folders and reports anything else it needs. No migration, `package.json` or lockfile change is expected.

## Tests that existing changes invalidate or enumerate

- `apps/backoffice/lib/shared/env-config.test.tsx`: "shows the label on the sign-in branch" asserted the label; it now asserts none (develop and staging). "puts the label in the layout flow, never as a fixed overlay on the shell" loops over signed in and signed out and expects the text "Environment: " on both; it narrows to the signed-in branch. "shows the label in the sidebar and in the phone header" (two labels) and the production error-page cases stay as they are.
- `apps/backoffice/components/shared/ui-session.test.tsx`: the `signIn` helper types a User name, which no longer exists, so it picks the role by option; "lists the demo credentials and has exactly one h1" reads `ella` from the old list and is rewritten to the dropdown criterion (AC-LGN-01, 02) and says so in its name; the wrong-password and the four landing cases keep their assertions.
- No test counts `Demo users`, `User name` or the sign-in label elsewhere (grep over `apps`, `scripts`, `packages` and `docs` found only the two files above, the form, the layout and `env-label.tsx`). `apps/api/README.md` lists four demo users and is API wording, left alone.
- `docs/demo-script.md` line 5 and the STATUS `app-env` row mention the sign-in screen or the label and are checked in wave 5.

## Real-API run (wave 4)

Own API and console ports and an own database, never another session's; start only processes this session starts. Users: paolo, rina, carlos, marco, ella, diane, demo, celia, leo, jun, each picked from the dropdown with `Demo#2026`, each expected on `homeFor` of its role (`/applications`, `/approvals`, `/approvals`, `/booking`, `/booking`, `/compliance`, `/demo`, `/rulesets`, `/rulesets`, `/collections`). The results go in `ship-state.md`.

## UI check result (wave 4)

Run once after the last code change, on this slice's own ports (API 4513, console 4514), own database (dropped afterwards), `next build` of the console first; servers stopped and the heavy lock released.

- Layout (the `layout-check` rules measured on `/login` at 375, 768, 1280, 1920 and 2560 px): no horizontal scroll, one `h1`, every select, input and button at least 44 px, pointer cursor on the select and the button, `not-allowed` on the disabled button, no env label. The card is 343 px wide with 16 px gutters at 375, 448 px centred at 768, and 448 px centred in the right 7/12 from 1280 up; the dark panel is 72 to 80 px tall below `lg` and full height from `lg`. Screenshots in `.playwright-mcp/login2-<width>.png`.
- Critique (own pass against DESIGN.md and PRODUCT.md, two P1 findings fixed before this run): the dark panel was about 265 px tall on a phone (grid rows split the height equally), now `auto` and 72 px; the panel statements and the demo-password hint were too small (now `text-base` and `text-sm`). Not changed: a password manager hint (Chrome, verbose: password forms should have a username field) because the form has no User name field by decision; a hidden username input would fix it and is a follow-up if wanted.
- Real API, ten users picked from the dropdown with `Demo#2026`: paolo /applications, rina /approvals, carlos /approvals, marco /booking, ella /booking, diane /compliance, demo /demo, celia /rulesets, leo /rulesets, jun /collections; each signed-in shell shows 2 env labels; opening `/login` signed in goes to the home of the role. No role: "Choose a role to sign in."; wrong password: "The sign-in details are not correct. Check them and try again." The only console error was that 401.
- Not run: the 429 message against the real API (the API's sign-in limit is 10 per minute per username; covered by the unit and component tests and by the route passing the status through), and a screen-reader pass (the labels, the alert role and tab order are asserted in the component tests).
- Review notes: the spec-review reported `openspec validate` as failing; it passes here (`Change 's13a-login-redesign' is valid`), and a MODIFIED requirement replaces the whole requirement, so the old sign-in label scenario is dropped on purpose.
