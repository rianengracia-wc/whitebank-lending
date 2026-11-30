Status: approved
Preset: full (the change touches permissions: a new role, route guards and a state change on cases and promises; the `rules-auditor` review is added)

# Waves: s8a-collections-core

Where we start: the whole of `tasks.md` (sections 1 to 5 and 6.1, 6.2) was written directly in the main session, outside this flow, and is uncommitted on `feat/s8a-collections-core` (rebased on develop `b763e56`). This plan brings it into the flow: nothing already written is trusted until a gate or an independent author has checked it. Open tasks: 6.3 (rebase, own lines in shared files, own migration range), 6.4 (PR output), 6.5 (reviews).

Shared-file owner: the main session (migrations, module wiring, `package.json`, the lockfile, `roles.ts`, `seed-data.ts`, `entities.ts`, `app.module.ts`, `openapi.spec.ts`, `STATUS.md`, `ROADMAP.md`). A parallel agent reports the change it needs.

| Wave | Sections (tasks.md) | Mode | Owner | AC ids | Priority |
|---|---|---|---|---|---|
| 1. Contracts freeze | 1 (roles, port, DTOs, codes), 2.1 (migration 1764006000000), 2.3 (seed), route list and OpenAPI skeleton | serial, adopt and verify | main session | AC-S8A-18, 19, 20 (roles, seed, route list) | Must |
| 2a. Independent Must tests | 4.1 to 4.9 for the Must criteria | parallel | `test-engineer`, from `docs/acceptance/s8a-collections-core.md` and the frozen contracts only (never the code or the existing tests) | AC-S8A-01, 02, 03, 06, 07, 09, 11, 14, 15, 16, 18, 19, 20, 23, 24, 25, 27 | Must |
| 2b. Backend rules | 2.2, 3 (service, rules, daily trigger, controller, wiring) | parallel (owns `packages/base/src/collections`, `packages/base/src/simulators`) | implementer agent in an isolation worktree, from the tasks and specs; reconciles with the code that exists and fixes whatever the independent tests find | AC-S8A-01 to 17, 23 to 27 | Must |
| 2c. Screens, shaped first | 5.1 to 5.4 | parallel (owns `apps/backoffice`, `packages/ui` nav icon); starts only after `/impeccable shape` and a `screens.md` the user confirms | UI agent in an isolation worktree | AC-S8A-22 | Should |
| 3. Reconcile | run the independent tests against the code; differences between the two authors are fixed in the code or, if the criterion was unclear, in the acceptance file first | serial | main session | all Must | Must |
| 4. Should criteria | AC-S8A-04, 05, 08, 10, 12, 13, 17, 26 (tests by the same independent author) and 22 | serial, droppable | main session | those ids | Should |
| 5. Gates and review (run by `/ship-change`) | scoped gate per wave, the full cache-bypassed gate, `/spec-review`, `rules-auditor`, `/code-review`, `/impeccable critique` (P0 and P1 fixed), the layout check at 375, 768, 1280, 1920 and 2560 px, a real-API walkthrough as Jun and, for the 403 path, as one other role, drift check, retro proposals, archive, PR draft | serial | main session, fresh agents for the reviews | AC-S8A-21 and all | Must |

Parallel groups: 2a, 2b and 2c have disjoint folders (tests under `apps/api/src/acceptance/s8a-independent` and `packages/base/src/**/*.spec.ts`, the collections module, the backoffice) and no `after:` link, so they run together (3 agents, the cap). 2c waits for the confirmed `screens.md`.

Notes
- Wave 1 is committed by the main session before any parallel work starts (`/ship-change` writes `ship-state.md` after every wave and gate).
- The test-engineer asserts stored fields only where the acceptance file or spec names the value: contact outcomes (`no_answer`, `wrong_number`, `reached`, `promise_to_pay`, `refused_to_pay`), channels (`call`, `sms`, `email`, `field_visit`), promise statuses (`open`, `kept`, `broken`), history kinds (`opened`, `reopened`, `contact`, `promise_recorded`, `promise_kept`, `promise_broken`, `cured`), problem codes (`CONTACT_OUTSIDE_HOURS`, `CONTACT_FREQUENCY_LIMIT`, `PROMISE_ALREADY_OPEN`, `CASE_CURED`). The history kinds and the problem codes are named in the design and the specs, not yet in the acceptance file: wave 1 adds them to the acceptance file first.
- Existing tests written from the code stay as extra cover; they never replace the independent Must tests.
- Gates that need the user stay with the user: the confirmation of `screens.md`, the merge.

## Adjustments made while shipping (recorded, not silent)
- `screens.md` is confirmed (Status: confirmed by the product owner), so wave 2c is unblocked.
- A worktree agent starts from the committed feature branch, and the backend and screens already exist (uncommitted). They are committed first as wave 1b ("adopt", with the tests written beside them), so that every agent sees them. Consequence: 2b (a backend implementer) and 2c (a UI builder) would only rewrite existing code. They become verification instead: the independent `test-engineer` (2a, told not to read the code or the existing tests) runs alone in the parallel group; its findings drive wave 3 (backend fixes in this session); the screens go to the critique and the layout check in wave 5.

## UI check result (wave 5)
- `/impeccable critique`, two isolated assessments. A (design review) 27/40: no P0, three P1, two P2, one P3. B (detector, overlay, measurements): detector `[]`, overlay "No anti-patterns found", no horizontal scroll, one h1, every target 44 px or more, muted text 8.2:1, focus ring visible on every control, no console errors from the screens.
- P1 fixed: (1) focus after submit: the button is `aria-disabled` (not `disabled`), focus moves to the first invalid field, and to the refusal message after the API says no; (2) the contact hours show above the form before anything is typed (`contactWindow` comes from the active configuration through the case DTO); (3) the case leads with the overdue figure, days past due and a status chip, and the promise card sits above the contact form.
- P2/P3 fixed: the tile grid wraps inside its column; the Simulated chips on the case page are down to the header chip and the note line; the promise status chip has a tone and a dot.
- Left for later (named, not built): the queue row grid on wide screens, keeping the bucket filter in the URL, a "next case" link, sorting by promises due or broken, "last contacted" on queue rows, a "date in 3 days" quick pick.
- Layout check (the `docs/ui-checks/layout-check.md` rules, run by script) at 375, 768, 1280, 1920 and 2560 px on `/collections` and a case: no failures.
- Real-API walkthrough (production builds of the API and the backoffice, own database and ports, under the heavy lock): signed in as Jun, loaded the feed (4 opened), opened a case, tried a contact at 00:13 Manila and read the rule refusal in words; signed in as Paolo (loan officer): Collections is absent from his navigation and `/collections` shows "Only the Collections team can work collection cases." with no case data. Console: only the expected 422 and 403 responses.
