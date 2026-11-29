# S8b Booked loans into collections (F1 and F2 loans reach F7)

Priority: Must = the slice does not work without it; Should = cut first if time runs short.

Slice: S8b (the second part of S8 Collections in ROADMAP.md, after S8a). Source: PRD F7 step 1 ("the daily core feed places the loan in a bucket"), 6.8, LND-CLX-001 (the daily feed from the core covers the loans the core holds, including the ones booked through F1 and F2), LND-CLX-004 (a case references its loan), LND-IH-007 (everything simulated is labelled). The Mechanics doc does not cover collections, so the Challenge column cites only what applies: CH-1.2 (role access), ES-1 (validation), ES-3 (immutable records), ES-4 (idempotency), ES-9 (failure switch).
AC ids use the S8B prefix. S/I/U = success / invalid input / unauthorized test required. The simulated core, every missed installment and every figure derived from them are SIMULATED and say so in every response and screen.
Requirement counted in this slice: **LND-CLX-001, booked-loan part, built whole** (feed, ageing, case, link, history, role guard, screens, tests). Dropped whole and named in docs/deferrals.md: a repayment or "mark installment paid" simulation (so a booked loan never cures in this slice), reminders, restructuring, and any change to LND-CLX-004 or 007 behaviour.
Scope rule: nothing is half built. F1, F2 and F6 (S3) behaviour, the S3b, S8a acceptance suites and every other existing acceptance suite stay unedited and green (AC-S8B-18).

## What the simulated core exposes today (read before this slice was planned)
- `sim_loan_accounts` (account number `SIM-<10 digits>`, principal, tenor, annual rate, totals, application id, created time) and `sim_schedule_rows` (per installment: number, instalment, interest, principal, balance). It has **no due dates and no paid or missed status**, and no feed: the S8a feed port reads only `sim_delinquent_loans`.
- So this slice adds the missing piece to the simulated core as new tables (existing `sim_*` tables are not altered): per-installment missed marks with a due date. Installment due dates are an assumption (A-S8b-1).

## Stored values and routes the tests rely on
- New routes, all `@Roles('demo_operator')` and refused in demo mode off with 403 like the switches: `GET /dev/booked-loans` (booked loans with account number, application id, borrower name, tenor, missed installment numbers) and `POST /dev/booked-loans/{accountNumber}/missed-installments` with `{ "installment": <1..tenor>, "daysPastDue": <integer 1..365, default 1> }`. Created answer 201 with `simulated: true`, the installment, its due date and its amount.
- Exact answers. `POST` 201: `{ simulated: true, accountNumber, installment, daysPastDue, dueDate: "YYYY-MM-DD", amount }`. `GET /dev/booked-loans` 200: `{ simulated: true, items: [{ simulated: true, accountNumber, applicationId, borrowerName, tenorMonths, missedInstallments: [<numbers, ascending>] }] }`, one item per booked loan, missed or not. Queue rows and the case detail gain `source` (`seed` or `booked`), `applicationId` (string or null) and `missedInstallments: [{ number, dueDate, amount }]` (empty for a seeded case). History: kind `installment_missed`, actor type `user` with the demo operator's name, detail `{ installment, dueDate, amount }`; the `opened` detail of a booked case is `{ accountNumber, bucket, daysPastDue, source: "booked", applicationId, missedInstallments: [<numbers>] }`. The 422 field names are `installment` and `daysPastDue`.
- Problem codes: 404 for an unknown account (only booked loans have accounts), 409 `INSTALLMENT_ALREADY_MISSED`, 422 field errors on `installment` and `daysPastDue`.
- Feed source for these loans is `booked`; seeded ones stay `seed`. A booked loan with at least one missed installment is in the feed. Days past due = the as-of date (tenant today) minus the due date of the earliest missed installment. Overdue amount = the sum of the missed installments' amounts from the core schedule (decimal.js). Outstanding balance = the core schedule balance after the last installment before the earliest missed one (the principal when installment 1 is the earliest missed).
- A case from a booked loan carries `applicationId` and its detail and queue answers include `source: "booked"`, `applicationId`, `missedInstallments` and `simulated: true`. Seeded cases carry `applicationId: null`.
- Case history kinds added: `installment_missed` (actor the demo operator, written only when a case already exists for that account). The `opened` entry of a booked case holds source, application id and the missed installment numbers.

## Booked loans in the feed (LND-CLX-001)
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S8B-01 | A loan booked through F1 (Maria) or F2 (Joel) and marked missed by the demo operator appears in the delinquency feed as source `booked`; a staff-triggered load opens one collection case for it with account number, borrower name (the applicant's), days past due, overdue amount, outstanding balance and bucket. A booked loan with no missed installment is not in the feed and gets no case. | LND-CLX-001, F7 step 1 | n/a | S | Must |
| AC-S8B-02 | Figures come from the simulated core's schedule and are exact decimal strings: overdue is the sum of the missed installments' amounts (two missed installments give twice a level instalment, plus the last one's different amount when it is last), outstanding is the schedule balance before the earliest missed installment, and nothing in lending code recomputes a schedule. | LND-CLX-001, PRD P2, ADR-001 | ES-2 | S | Must |
| AC-S8B-03 | The booked loan ages: days past due is counted from the earliest missed due date and the as-of date of each load, so a load a day later (clock pinned) gives one more day and moves the case across a bucket edge (30 to 31, 60 to 61, 90 to 91) on the right day, re-bucketing the open case with its contact log and promise kept. | LND-CLX-001 | n/a | S | Must |
| AC-S8B-04 | The seeded delinquent loans (SIM-D-0001 to 0004) are unchanged: same figures, source `seed`, no application link; S8a loads, buckets, overview and queue behave as before, and booked and seeded cases appear together in the same queue, overview and bucket filter. | LND-CLX-001 | n/a | S | Must |
| AC-S8B-05 | Loading twice, or two loads at the same time, leaves one case per booked loan (the account number is the key across sources); a second missed installment on the same loan refreshes the existing case's figures and adds no case. | LND-CLX-001 | ES-4 | S | Must |
| AC-S8B-06 | The feed failure switch still applies: with `delinquency_feed` in outage or malformed mode a load answers 503 `FEED_UNAVAILABLE` and changes nothing, booked cases included; the next load after the switch clears opens the case. | LND-CLX-001 | ES-9 | S | Must |

## The case links back to its application (LND-CLX-001, F7)
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S8B-07 | A booked case stores and returns the application id and the loan account number; the case page shows a "Booked loan" tag, the application reference as a link for the roles that may open applications, and the missed installments (number, due date, amount) labelled simulated. The Collections role itself still cannot read applications (AC-S8A-19 unchanged); it sees the reference only, with the link inert. | LND-CLX-001, F7 | CH-1.2 | S, U | Must |
| AC-S8B-08 | The queue and overview rows show the source (Booked loan or Simulated seed) and the queue can be read for both; a case from a booked loan cannot be created without an application (the link is stored, never guessed from the borrower name). | LND-CLX-001 | n/a | S | Should |

## Case history (LND-CLX-004)
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S8B-09 | The `opened` history entry of a booked case records source `booked`, the application id and the missed installment numbers, actor system or the collector who loaded, with the simulated label. A missed installment marked while a case already exists adds an `installment_missed` entry (actor the demo operator, installment number, simulated label) in the same transaction as the mark; the history stays append-only. | LND-CLX-004 | ES-3 | S | Must |

## The demo operator marks an installment missed (LND-IH-007)
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S8B-10 | The demo operator, in demo mode, marks installment n of a booked loan missed with a days-past-due value (default 1); the due date is stored as tenant today minus that value; the answer says `simulated: true`. Nothing in the F1, F2 or F6 data (applications, history, booking requests, schedule rows, loan accounts) changes. | LND-IH-007 | n/a | S | Must |
| AC-S8B-11 | Only the demo operator may use the two demo routes: loan officer, approver, loan ops, supervisor, Compliance, credit risk, tenant admin and Collections get 403 and no token gets 401, changing nothing; with demo mode off even the demo operator gets 403. | LND-IH-007, LND-CMP-011 | CH-1.2 | S, U | Must |
| AC-S8B-12 | Invalid input is rejected with a field-level error and nothing is stored: installment not an integer, below 1 or above the loan's tenor; days past due not an integer from 1 to 365; an unknown account number answers 404; marking the same installment again answers 409 `INSTALLMENT_ALREADY_MISSED` and changes nothing. | LND-IH-007 | ES-1 | I | Must |
| AC-S8B-13 | Marking is idempotent under concurrency: two simultaneous marks of the same installment give one 201 and one 409 and one stored row. | LND-IH-007 | ES-4 | S | Should |
| AC-S8B-14 | The stored missed marks are not editable or deletable through any route; a mark cannot be undone in this slice (the repayment simulation is deferred whole). | LND-IH-007 | ES-3 | S | Should |

## Simulated labelling, logs, screens, seed, regression
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S8B-15 | Every new response, the booked cases, the missed installments and the new screens carry the "simulated" label; the label is also on the history entries. | LND-IH-007 | n/a | S | Must |
| AC-S8B-16 | The Demo operator page lists booked loans and has a form to mark an installment missed (installment, days past due), shows the stored result labelled Simulated, shows field errors and the 403 and 409 answers in words, works at phone and desktop widths, and a user of another role who opens it sees a clear "not allowed" message with no data. The Collections page and case page work as in AC-S8A-22 with the Booked loan tag and application link added. Data only through `lib/queries.ts` and `lib/resources.ts`. | LND-IH-007, LND-CLX-001 | Mechanics responsive application | Screen model and component tests; layout check at 375, 768, 1280, 1920 and 2560 px against the real API (docs/ui-checks/layout-check.md), run by hand | Should |
| AC-S8B-17 | Neither borrower names nor notes are written to application logs when a booked case is loaded or marked. | AGENTS.md | n/a | S | Must |
| AC-S8B-18 | The F1, F2, F6 (S3), S3b and S8a acceptance suites pass unedited; no existing `sim_*` table, role permission or route list entry other than the new demo routes changes, and the permission table of existing roles equals what it was. | n/a | n/a | S | Must |
| AC-S8B-19 | No seeder is added: a booked loan comes from running F1 or F2, then the demo operator's mark. The migration (range 1764010...) is additive, re-runnable on a deployed database and has a working `down`. | n/a | n/a | S | Must |

## Deferred (whole, named in docs/deferrals.md)
- Repayment and "mark installment paid" simulation, so a booked loan can cure through the feed: not built; booked cases stay open in this slice.
- Reminders, restructuring, write-off, fair collection scripts and complaints, collection strategies: as in S8a.
- Showing the collection case on the application screen: it would change F1/F2 screens and tests that must stay unedited.
