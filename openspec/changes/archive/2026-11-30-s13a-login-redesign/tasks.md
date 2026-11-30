## 1. Tests first (commit them failing, before the code they cover)

- [x] 1.1 `apps/backoffice/lib/login/demo-users.test.ts`: ten entries in the acceptance order, carlos wording carries the PHP 100,000 limit, usernames unique, every option value is the seeded username of that role (AC-LGN-02, AC-LGN-03)
- [x] 1.2 `apps/backoffice/lib/login/sign-in-message.test.ts`: 401 and 422 give the unchanged text and name neither field, 429 gives the wait text, 500 and `null` give "not available", `MISSING_ROLE_MESSAGE` is "Choose a role to sign in." (AC-LGN-04, AC-LGN-06)
- [x] 1.3 `apps/backoffice/components/login/login-form.test.tsx`: one role `Select` with the ten options and "Choose a role", no User name field and no user names outside the dropdown, picking each role then typing the password posts that role's username, the Password starts empty and is not filled by a pick, Sign in with no role sends no request and shows the missing-role alert, the demo password hint, the alert for 401, 422, 429 and a thrown fetch, the redirect to `homeFor` for each of the ten roles, the busy state, labels present, one `h1` (AC-LGN-01 to 07, AC-LGN-12, AC-LGN-14)
- [x] 1.4 `apps/backoffice/lib/shared/env-config.test.tsx`: change "shows the label on the sign-in branch" to assert no `env-label` and no "Environment:" for `develop` and `staging`; narrow "puts the label in the layout flow" to the signed-in branch; keep the two-label count and the production error-page cases unchanged (AC-LGN-10, AC-LGN-11)
- [x] 1.5 `apps/backoffice/components/shared/ui-session.test.tsx`: its `signIn` helper types a User name, which no longer exists, so it picks the role by option instead (the four AC-F1-01 landing cases and the wrong-password case keep their assertions); change "lists the demo credentials and has exactly one h1" to the new criterion (the dropdown, not the old list) and say so in the test name; read the `/login` redirect test (`app/login`, find it by grepping `redirect` and `homeFor` in `*.test.*`) and name it for AC-LGN-08; the proposal-verifier found none (`session.test.ts` covers only `requireAction`), so add a test that `LoginPage` redirects a signed-in user to `homeFor(role)` (AC-LGN-08, AC-LGN-15)
- [x] 1.6 Run them and confirm 1.1 to 1.4 fail for the right reason (a missing module or the old markup), then commit the tests alone (test-first commit, then the code in a second commit)

## 2. Pure logic

- [x] 2.1 `apps/backoffice/lib/login/demo-users.ts`: `DEMO_USERS` (username, name, role wording; ten entries incl. carlos and jun), `DEMO_PASSWORD`, `optionLabel(user)` (AC-LGN-02, AC-LGN-03)
- [x] 2.2 `apps/backoffice/lib/login/sign-in-message.ts`: `signInMessage(status: number | null)` and `MISSING_ROLE_MESSAGE` (AC-LGN-04, AC-LGN-06; assumptions A-S13a-1, A-S13a-2)

## 3. Component and layout

- [x] 3.1 Rewrite `apps/backoffice/components/login/login-form.tsx` per design D1 to D8: render only, one `useState` for the picked username, the shared `Select`, `inputClass`, `Button` and `Alert`; keep the request, the redirect via `homeFor` and `router.refresh()`; delete the inline `DEMO_USERS`, `DEMO_PASSWORD`, the User name field and the Demo users block (AC-LGN-01 to 07, AC-LGN-12)
- [x] 3.2 `apps/backoffice/app/layout.tsx`: signed-out branch drops the `EnvLabel` wrapper and drops `max-w-md` and the padding so the sign-in page is full-bleed (design D2); the signed-in `badge` and `ConsoleEnvError` stay (AC-LGN-10, AC-LGN-11)
- [x] 3.3 Confirm `app/login/page.tsx` is unchanged (the redirect of a signed-in user stays; AC-LGN-08) and the BFF allow-list, API and contracts are untouched (`git diff --stat` shows none; AC-LGN-15)

## 4. Verify

- [x] 4.1 `pnpm --filter @whitebank/backoffice test`, `typecheck` and `lint`; the F1, F2 and F6 suites unedited and green (AC-LGN-15)
- [x] 4.2 Run the app against the real API on this slice's own ports and database (never another session's); sign in as paolo, rina, carlos, marco, ella, diane, demo, celia, leo and jun by picking the role, each lands on its `homeFor` screen; record the ten results (AC-LGN-09)
- [x] 4.3 Layout check (`docs/ui-checks/layout-check.md`) on `/login` at 375, 768, 1280, 1920 and 2560 px, no failures; screenshot each width; check the long carlos option at 375 px (AC-LGN-13)
- [x] 4.4 `impeccable critique` of the built screen against `DESIGN.md` and `PRODUCT.md` (shape done in design D1), fix what it finds, then `polish` once; save the critique under `.impeccable/critique/` as the earlier slices did (AC-LGN-12, AC-LGN-14)
- [x] 4.5 Keyboard pass: tab order, choosing a role with the keyboard, focus ring visible, the alert announced (AC-LGN-14)

## 5. Docs (last, after merging `origin/develop`)

- [x] 5.1 Merge `origin/develop` into this branch (no rebase, no force); re-check that `DEMO_USERS` still has carlos and jun and that `openspec/slices.json` and `login-form.tsx` kept PR 43's content; rerun 4.1 if the merge changed code
- [x] 5.2 `docs/STATUS.md`: an S13a row (Done, or In test if 4.2 or 4.3 was not run) linking the acceptance file, the change folder and the test files, and the Priority counts line for `s13a-login-redesign.md` (count Must, Should and Total from the acceptance file and update the Total row); the `app-env` row's "console environment label" wording gets "(signed-in shell only since S13a)"
- [x] 5.3 `docs/architecture.md`: a "Built in S13a (sign-in redesign)" section (the `lib/login` module, the role dropdown, no label on sign-in, the 429 wording) and the status line at the top
- [x] 5.4 `docs/PLAN.md`: an S13a row; `docs/ai-evidence.md` (and `docs/submission/ai-evidence.md` if it carries a per-slice table; the two files differ, so read both first): one row each for planning and for the build and the critique
- [x] 5.5 `docs/demo-script.md`: line 5 says every user signs in with `Demo#2026`; add that the role is picked from the dropdown only if the wording would otherwise mislead; grep `docs/` for "Demo users" and "sign-in page" label wording (`deployment.md`, `flows.md`) and fix any that now misdescribe the screen; do not regenerate `flows.pdf` unless a diagram changed
- [x] 5.6 `openspec/slices.json`: add the `s13a-login-redesign` entry in the shape of the others, keeping every existing entry (carlos and jun included)
- [x] 5.7 `/spec-review`, manual test and `/code-review` until each is clean; do not push, do not open the PR, do not edit `AGENTS.md`, `docs/adr` or `openspec/config.yaml`
