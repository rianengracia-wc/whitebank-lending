# Failure switch buttons on the Demo page (S12a)

Priority: Must = the slice does not ship without it; Should = cut first if time runs short.

Slice: S12a. Source: ADR-002 R3 and A40 (the simulator failure switches, demo operator only, demo mode only) and the demo script, which today sets a failure with `curl`. This slice gives the demo operator buttons for the two failures the demo needs. No PRD requirement changes; the switches, their routes and their rules are built (S3).
Keys as in f1-auto-approve.md. S/I/U = success / invalid input / unauthorized test required. AC ids use the S12A prefix.
Console only (`apps/backoffice`). No API, migration, rule, role, action or dependency change. Nothing here changes AC-F1-*, AC-F2-*, AC-S3-* (F6), AC-S8B-* or the booking, retry or bureau behaviour: the buttons call the routes that already exist.
Everything on the section is SIMULATED (ADR-002): it carries the Simulated label.

## Definitions the tests rely on (assumptions A-S12A-1 to 3, in docs/assumptions.md)
- **"Core outage for 3 calls"** is `PUT /dev/simulators/core` with `{ "mode": "outage", "times": 3 }`; **"bureau outage for 3 calls"** is `PUT /dev/simulators/bureau` with `{ "mode": "outage", "times": 3 }`. The 3 is the port's bounded attempts: one booking (or one bureau check) uses all 3 calls and fails, and the switch then clears itself. A retry of the booking therefore finds the core working (AC-S3-02, AC-S3-05 read in `apps/api/src/acceptance/s3/decision-path.acceptance.spec.ts` show "3 attempts" for the bureau; the booking figure is checked in the walkthrough, AC-S12A-11, from the stored `attempts`, not worked out by hand).
- **Current state** comes from `GET /dev/simulators`, which returns all six switches (`bureau`, `kyc_aml`, `core`, `delinquency_feed`, `virus_scan`, `ocr`), each `{ mode, remaining }`. The section lists all six in words so a switch set through the API shows too: `Working` (mode off), `Outage, 2 calls left`, or `Outage until cleared` (remaining null).
- **Clear all failures** sends `PUT /dev/simulators/<name>` with `{ "mode": "off" }` for each switch whose mode is not off. With none to clear the button is disabled.
- **Demo mode off** is read from the API's own answer: `GET /dev/simulators` is 403 when `DEMO_MODE` is false. The console shows the notice then and no button; it never decides demo mode itself (hiding by role or flag is cosmetic, the API enforces, ADR-003).
- No confirmation step: a switch is reversible by Clear and moves no money. The section says what each button will do before it is pressed.

## Simulate a failure section (Demo page)
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S12A-01 | The demo operator, demo mode on, sees a "Simulate a failure" section with the Simulated label; the core and the bureau each in a group with their button and their state in words (Working, Outage with calls left, Outage until cleared) beside it, the other four switches in a list below, and one summary line (`No failure is armed.` or `Armed: Bureau (Outage, 1 call left), Core (...).`, in switch order) announced politely to a screen reader; all read from `GET /dev/simulators`. An armed state is marked by a label and a warning tint, never by colour alone. | ADR-002 R3 | S, I | Must |
| AC-S12A-02 | "Make the next booking fail" sends `PUT /dev/simulators/core` with mode outage and times 3 and nothing else; the state then shows Core: Outage, 3 calls left. | ADR-002 R3 | S, I | Must |
| AC-S12A-03 | "Make the next bureau check fail" sends `PUT /dev/simulators/bureau` with mode outage and times 3 and nothing else; the state then shows Bureau: Outage, 3 calls left. | ADR-002 R3 | S, I | Must |
| AC-S12A-04 | "Clear all failures" sends mode off for each switch that is not off and for no other; the state then shows every switch Working; with every switch already Working the button is disabled and sends nothing. | ADR-002 R3 | S, I | Must |
| AC-S12A-05 | Demo mode off (the API answers 403): the section shows a notice that demo mode is off and the switches cannot be changed, no button, and no PUT is sent. | A40 | S, I, U | Must |
| AC-S12A-06 | A refused PUT (403, 404, 422) shows the API's RFC 9457 `detail` in an alert in the section, and the state shown is re-read from the API, not guessed. | ADR-003 | I, U | Should |
| AC-S12A-07 | Any role except the demo operator sees only "Only the demo operator can use this page." and no call to `/dev/simulators` is made. | ADR-003 R1 | U | Must |
| AC-S12A-08 | The BFF proxy forwards `GET dev/simulators` and `PUT dev/simulators/<name>` and refuses every near miss with 404 or 405 without reaching the API: `GET dev/simulators/<name>`, `PUT dev/simulators`, `PUT dev/simulators/<a>/<b>`, `POST` and `DELETE` on both. (Changes AC-S3-33, which asserted these two were refused.) | ADR-003 | S, I | Must |
| AC-S12A-09 | While a PUT is in flight the buttons are disabled and show a pending word, so one press sends one request. | ADR-002 R3 | S | Should |
| AC-S12A-10 | The Demo page passes `docs/ui-checks/layout-check.md` with no failure at 375, 768, 1280, 1920 and 2560 px: no sideways scroll, 44 px targets, pointer and not-allowed cursors, one `h1`, the section on the page's one content column. | PLAN DoD 9 | manual + check | Must |
| AC-S12A-11 | Real-API walkthrough on the demo stack: sign in as the demo operator and press "Make the next booking fail"; as Ella submit and book an approved case, which lands in Booking failed with the stored `attempts` and reason; as Marco retry the booking, which books once (one loan account, one disbursement); the demo operator's section then shows Core: Working. | ADR-002 R3 | manual | Must |
| AC-S12A-12 | F1, F2 and F6 are unchanged: the F1, F2, S3, S3b, S8b and S6c acceptance suites and the existing backoffice tests pass without edit, except the one S3 proxy assertion AC-S12A-08 replaces. `git diff` shows no change under `apps/api`, `packages/` or any migration. | - | regression | Must |
| AC-S12A-13 | The Demo page intro and the demo operator's landing text no longer say the switches are used through the API. | - | S | Should |

Must 10, Should 3, total 13.

## Deferred (dropped whole, named in docs/deferrals.md)
- Buttons for the other failure modes (timeout, malformed, failure after commit) and for KYC/AML, the delinquency feed, virus scan and OCR: they stay reachable through the API. Reason: the demo needs two failures.
- A custom call count: the 3 is fixed.
- Live polling of the switch state: it refreshes after each press and on page load.
