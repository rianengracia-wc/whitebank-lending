# Staff sign-in redesign (S13a)

Priority: Must = the slice does not ship without it; Should = cut first if time runs short.

Slice: S13a. Source: no PRD requirement of its own; it reshapes the sign-in screen that serves LND-PLT-001 (staff sign in with demo credentials, AC-F1-01) and changes the environment label scenario of the `backoffice-shell` spec (archived change `2026-11-30-app-env`). Post-MVP polish, so there is no Mechanics (CH-n) reference.
Keys as in f1-auto-approve.md. Test kinds: U = unit (Vitest, pure function), C = component or server render test (Vitest), R = real-API run against the running API and console. All services SIMULATED; the users are synthetic seed data.
Console only: `apps/backoffice`. No API, contract or migration change. Nothing here changes AC-F1-*, AC-F2-* or AC-F6-* behavior: the sign-in request, the cookie, the landing screen of each role and every other screen stay as they are.

Definitions used below. A **demo role entry** is one row of the demo users data (`lib/login/demo-users.ts`): username, full name and the role wording shown in the list. There are ten, one per seeded user (see AC-LGN-02).

## The role list
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-LGN-01 | The sign-in screen no longer prints every demo user and has no User name field. It has one role dropdown, drawn with the shared `Select` (cursor pointer, drawn chevron, 44 px high, no browser-default look), labelled "Role", with a first option "Choose a role" that has no username, then the Password field and the Sign in button. No list, table or paragraph of user names is on the page. | LND-PLT-001 | C | Must |
| AC-LGN-02 | The dropdown lists the ten roles of the seeded users, in this order, each as a role name and the person: Loan officer (Paolo Tan), Approver (Rina Aquino), Approver, PHP 100,000 limit (Carlos Mendoza), Loan operations (Marco Bautista), Loan operations supervisor (Ella Reyes), Compliance (Diane Yu), Demo operator (Demo Operator), Credit risk manager (Celia Ortiz), Tenant administrator (Leo Santiago), Collections (Jun Ramos). The second approver is its own option, so the low-limit user can be picked. The demo users stay as data in one pure module, not as markup. | LND-PLT-001 | U, C | Must |
| AC-LGN-03 | The option a user picks is the account that signs in: each of the ten options carries that role's username as its value (paolo for Loan officer, carlos for the PHP 100,000 approver, and so on for all ten), and the sign-in request sends that username with the typed password. | LND-PLT-001 | U, C | Must |
| AC-LGN-04 | Signing in needs a role: with "Choose a role" still selected, Sign in sends no request and shows the message "Choose a role to sign in." (a `role="alert"`, assumption A-S13a-2). The user name cannot be typed on this screen; the API sign-in route is unchanged and still accepts any username from another client. | LND-PLT-001 | U, C | Must |
| AC-LGN-05 | The password is never filled by the role pick. The screen says once, near the role dropdown, that the demo password is `Demo#2026`; the Password field stays empty and typed. | LND-PLT-001 | C | Must |

## Behaviour that stays
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-LGN-06 | A failed sign-in answered 401 or 422 shows the same message as today ("The sign-in details are not correct. Check them and try again."), which never names the user name or the password. A 429 shows a message that says to wait and try again and names neither field. Any other status, and a network failure, shows "Sign-in is not available right now. Try again." The message is in a `role="alert"`. The wording is chosen by a pure function of the status. | LND-PLT-001 | U, C | Must |
| AC-LGN-07 | A successful sign-in goes to the home screen of the role (`homeFor`) and refreshes; the request is `POST /api/session` with the picked username and the typed password, and the button shows "Signing in" and is disabled while it runs. | LND-PLT-001 | C | Must |
| AC-LGN-08 | A signed-in user who opens `/login` is sent to the home screen of their role, as today. | LND-PLT-001 | C | Must |
| AC-LGN-09 | Signing in as every seeded user against the real API (paolo, rina, carlos, marco, ella, diane, demo, celia, leo, jun) with the password `Demo#2026` lands each on the home of their role, picking the role from the dropdown for each. | LND-PLT-001 | R | Must |

## No environment label on the sign-in screen
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-LGN-10 | The sign-in page shows no environment label for any `APP_ENV` (`develop` or `staging`): no `data-testid="env-label"` and no text "Environment:" in the page. | n/a | C | Must |
| AC-LGN-11 | The signed-in shell still shows the label in the sidebar and in the phone header (two labels), in the layout flow and never fixed. The fail-fast error page for a missing or invalid `APP_ENV` or `API_BASE_URL` in production is unchanged and still shows no label. | n/a | C | Must |

## Look and layout
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-LGN-12 | From 1024 px the screen is a split: a dark brand panel (brand mark, product name, a heading, three plain statements taken from PRODUCT.md and a note that the external services are simulated) beside a pale side with one `h1` (a short welcome), one line of purpose and one white bordered card holding the role dropdown, Password, the demo-password hint, the error alert and the Sign in button. Colours, fonts, radii and focus ring come from the design tokens (`DESIGN.md`); nothing is hard-coded. | LND-PLT-003 | C | Should |
| AC-LGN-13 | The screen is usable at 375, 768, 1280, 1920 and 2560 px: no horizontal scroll, the card centred, every control at least 44 px high, a pointer cursor on the dropdown and the button, `not-allowed` on the disabled button, one `h1`. `docs/ui-checks/layout-check.md` reports no failure on `/login` at the five widths. | n/a | R | Must |
| AC-LGN-14 | Keyboard and screen reader: every control has its label, the dropdown can be chosen with the keyboard alone, the error alert is announced, and focus shows the amber ring. | n/a | C, R | Should |

## Scope guards
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-LGN-15 | The API, `packages/contracts`, the proxy allow-list and the migrations are untouched. The F1, F2 and F6 acceptance suites and the existing sign-in tests pass without a loosened assertion; a test that must change (it counted the sign-in label, or read a user name from the old list) is changed to the new criterion above and says so. | n/a | R | Must |
