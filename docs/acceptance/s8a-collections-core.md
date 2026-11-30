# S8a Collections core, staff only (F7 steps 1 and 2: Teresa Villanueva, 34 days past due)

Priority: Must = the slice does not work without it; Should = cut first if time runs short.

Slice: S8a (the first part of S8 Collections in ROADMAP.md). Source: PRD F7 steps 1 and 2, 6.8, LND-CLX-001, LND-CLX-004, LND-CLX-007, LND-CMP-011 (the PRD's roles table gives Collections the collector queue and promises to pay).
Keys as in f1-auto-approve.md (`CH-n.m`, `ES-n`). The Mechanics doc does not cover collections, so the Challenge column cites only what applies: CH-1.2 (role access), ES-1 (validation), ES-3 (immutable records), ES-4 (idempotency).
AC ids use the S8A prefix. S/I/U = success / invalid input / unauthorized test required. The delinquency feed, the delinquent loans and every figure in them are SIMULATED (LND-IH-007) and say so in every response and screen.
Connection to F1, F2 and F6: none yet, by design. This slice reads delinquent loans only from its own simulated feed (seeded `sim_delinquent_loans`), never from loans booked through F1 or F2, and has no link to Maria, Joel or Ramon; their behaviour and acceptance suites are untouched. Feeding F1 and F2 booked loans into collections is the next slice, s8b, which adds a second source behind the same feed port.
Scope rule: every requirement in this slice is built completely (backend rules, role guards, screen, case-history entries, a test per criterion); anything not built is a whole requirement named under Deferred at the end. Interpretation of LND-CLX-007: the brief scopes it to permitted hours and frequency; scripts and complaint logging (the rest of the fair-collection wording) belong to LND-CMP-009 and are deferred as that whole requirement.
Bucket bounds, contact hours, frequency limits and promise limits are a seeded, versioned collections configuration (v1, the project's pattern for configuration: seeded, version pinned, no editor yet). The values are assumptions A-S8a-1 to A-S8a-3 in docs/assumptions.md, written with this change.

## Stored values and routes the tests rely on
Exact values, so a test never guesses (taken from the specs and design D7, D8):
- Routes, all `@Roles('collections')`: `POST /collections/feed/load`, `GET /collections/overview`, `GET /collections/queue` (optional `?bucket=`), `GET /collections/cases/{id}`, `POST /collections/cases/{id}/contacts`. Money is a decimal string; every body says `simulated: true`.
- Buckets with configuration v1: `1-30`, `31-60`, `61-90`, `90+`. Case status: `open`, `cured`. Promise status: `open`, `kept`, `broken`.
- Contact channels: `call`, `sms`, `email`, `field_visit`. Outcomes: `no_answer`, `wrong_number`, `reached`, `promise_to_pay`, `refused_to_pay`. A promise comes with `promiseAmount` (decimal string) and `promiseDate` (YYYY-MM-DD) and only for `promise_to_pay`.
- Case history kinds: `opened`, `reopened`, `contact`, `promise_recorded`, `promise_kept`, `promise_broken`, `cured`; actor type `user` (the collector) or `system` (the daily trigger); every entry is labelled simulated. A contact entry holds the contact id and the outcome code, never the note.
- Refusals are problem+json with a stable `code`: 422 `CONTACT_OUTSIDE_HOURS` (detail "Contacts are allowed from 08:00 to 19:00 (Asia/Manila). It is 22:30 now."), 422 `CONTACT_FREQUENCY_LIMIT` (details "This case already has 1 contact today; the limit is 1 per day." and "This case already has 3 contacts in the last 7 days; the limit is 3."), 409 `PROMISE_ALREADY_OPEN`, 409 `CASE_CURED`; a field error is 422 with `errors[].field` (`channel`, `outcome`, `note`, `promiseAmount`, `promiseDate`, `bucket`); an unknown or malformed case id is 404; a feed outage, a malformed feed or an empty feed while cases are open is 503 with code `FEED_UNAVAILABLE`.
- The feed failure switch is `delinquency_feed` with modes `off`, `outage`, `malformed`, set through `PUT /dev/simulators/delinquency_feed` by the demo operator. The seeded loans are SIM-D-0001 (Gabriel Cruz, 12 days, overdue 3250.00, balance 61500.00), SIM-D-0002 (Teresa Villanueva, 34, 8400.50, 48000.00), SIM-D-0003 (Lorna Dizon, 75, 21300.00, 92750.25), SIM-D-0004 (Benedict Ocampo, 120, 45999.99, 150000.00); the collector is `jun` with the demo password.
- The daily trigger is `CollectionsService.tick(now: Date)`, exported from `@whitebank/base` and resolved from the app with `app.get(CollectionsService)`; it answers `{ loaded: true }` when it loaded the feed and `{ loaded: false }` when a load for that tenant date had already run. The in-process hourly timer that calls it starts only when `COLLECTIONS_DAILY_FEED=true`; tests call `tick` directly.
- Success is 201 for the two POST routes, 200 for the GETs and the switch PUT; an unknown switch mode is 422. The newest `collections_config` row by `created_at` is the active version. A contact counts toward the rolling 7 days when its time is later than the new contact's time minus 7 x 24 hours; the day limit counts contacts on the same calendar day in Asia/Manila.
- The server clock decides the time of a contact. A test pins it (the clock is a provider, `CollectionsClock`, with `set(date | null)`).

## Delinquency feed and buckets (LND-CLX-001)
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S8A-01 | A staff-triggered load of the simulated daily core feed creates one collection case per delinquent loan, with account number, borrower name, days past due, overdue amount, outstanding balance and bucket. Teresa Villanueva (34 days past due) is in the 31-60 bucket. | LND-CLX-001, F7 step 1 | n/a | S | Must |
| AC-S8A-02 | Buckets are 1-30, 31-60, 61-90 and 90+ days past due; the days 30/31, 60/61 and 90/91 fall on the right side of each edge. | LND-CLX-001 | n/a | S | Must |
| AC-S8A-03 | The bucket overview gives, per bucket, the number of open cases and the total overdue amount, as exact decimal strings that equal the sum of the cases. | LND-CLX-001 | ES-2 | S | Must |
| AC-S8A-04 | Loading the same day's feed twice creates no second case for a loan; the figures are refreshed and an open contact log and promise are kept. | LND-CLX-001 | ES-4 | S | Should |
| AC-S8A-05 | A loan that is no longer in the feed becomes Cured and leaves the queue and the overview; its contact log stays readable. | LND-CLX-001 | n/a | S | Should |
| AC-S8A-23 | The feed is loaded daily by itself: a daily trigger, when enabled, loads the feed once per Manila day (a second tick the same day does nothing) and records a system history entry; the staff-triggered load stays available. | LND-CLX-001 | ES-4 | S | Must |
| AC-S8A-06 | The feed, every case, every bucket figure and the screens carry the "simulated" label. | LND-IH-007 | n/a | S | Must |

## Collector queue and case (LND-CLX-004)
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S8A-07 | The queue lists open cases, most days past due first, and can be filtered by bucket. | LND-CLX-004, F7 step 2 | n/a | S, I | Must |
| AC-S8A-08 | The case view shows the loan figures, the contact log and the promise to pay; an unknown case id answers 404. | LND-CLX-004 | ES-1 | S, I | Should |

## Configuration (LND-CLX-001, LND-CLX-007)
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S8A-24 | Bucket bounds, permitted hours, frequency limits and promise limits are read from the active seeded collections configuration version (v1); each contact stores the version it was checked against and each case the version of the load that last refreshed it, and a later version changes new loads and contacts without changing stored contacts. Only an unchanged v1 exists in the seed; there is no editor. | LND-CLX-001, LND-CLX-007, PRD P1 | ES-3 | S | Must |

## Case history (LND-CLX-004)
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S8A-25 | Every case keeps an append-only history: opened by a feed load, each contact, promise recorded, kept or broken, and cured, each with actor (collector or system), time and the simulated label; the case view shows it. | LND-CLX-004 | ES-3 | S | Must |

## Contact log (LND-CLX-004)
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S8A-09 | The collector logs a contact with a channel (call, SMS, email, field visit), an outcome code from the seeded list and a note; the entry stores the collector, the server time and the rule version. An unknown channel or outcome, a missing field or a note over 1,000 characters is rejected with a field-level error and nothing is stored. | LND-CLX-004 | ES-1 | S, I | Must |
| AC-S8A-27 | The feed port has a failure switch like the other simulated ports (outage, malformed; ADR-002 R3): when it is on, or when the feed is empty while cases are open, a load answers 503 with the code `FEED_UNAVAILABLE` and a readable message and changes nothing (no case, history or promise change), and the next load after the switch clears works. Only the demo operator sets it, only in demo mode. | LND-IH-007, LND-CLX-001 | ES-9 | S, U | Must |
| AC-S8A-26 | A contact or promise on a Cured case is refused with 409 and a readable message; nothing is stored. A case that is Cured is still readable by id and its history stays visible. | LND-CLX-004 | ES-1 | I | Should |
| AC-S8A-10 | The contact log is append-only: no route edits or deletes an entry and the database refuses both. | LND-CLX-004 | ES-3 | S | Should |

## Promise to pay (LND-CLX-004)
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S8A-11 | A contact with the outcome "promise to pay" must carry a promised amount and date; the promise is stored Open and linked to the contact. The amount must be a decimal string above zero and not above the outstanding balance, and the date today or later and within 30 days; anything else is rejected and nothing is stored. | LND-CLX-004, F7 step 2 | ES-1, ES-2 | S, I | Must |
| AC-S8A-12 | A case with an Open promise refuses a second promise with 409 and a readable message; nothing is stored. | LND-CLX-004 | ES-1 | I | Should |
| AC-S8A-13 | When a later feed load is past the promised date and the loan is still delinquent, the promise becomes Broken; when the loan has left the feed (Cured) the promise becomes Kept. | LND-CLX-004 | n/a | S | Should |

## Contact rules (LND-CLX-007)
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S8A-14 | A contact logged outside the permitted hours (08:00 up to 19:00, Asia/Manila, by the server clock) is refused with 422 naming the hours rule; nothing is stored. This is F7 step 2: "contact rules block calls outside permitted hours". | LND-CLX-007, F7 step 2 | n/a | S | Must |
| AC-S8A-15 | The hour edges hold: 07:59 refused, 08:00 allowed, 18:59 allowed, 19:00 refused. | LND-CLX-007 | n/a | S | Must |
| AC-S8A-16 | At most one contact per case per Manila calendar day and three per case in any rolling 7 days; the next is refused with 422 naming the frequency rule, and nothing is stored. | LND-CLX-007 | n/a | S | Must |
| AC-S8A-17 | The rules apply to every channel, and the refusal text is plain staff language with the rule and its limit. | LND-CLX-007 | n/a | S | Should |

## Access
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S8A-18 | Only the Collections role (seeded user Jun Ramos) can load the feed, read the overview, queue and cases, log contacts and record promises. Loan officer, approver, loan ops, supervisor, Compliance and the demo operator get 403 and nothing changes; no token gets 401. | LND-CMP-011 | CH-1.2, ES-1 | U | Must |
| AC-S8A-19 | The Collections role has no access to applications, decisions, bookings or the compliance queue (403), and no existing role gains or loses any permission. | LND-CMP-011 | CH-1.2 | U | Must |

## Seed and non-regression
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S8A-20 | The seed (the tracked seeder `collections-demo`, appended after the existing ones so a deployed database gets it too) adds Jun Ramos (Collections), the collections configuration v1 and four simulated delinquent loans across the four buckets, including Teresa Villanueva at 34 days past due; running it twice leaves one of each. They are not linked to any F1, F2 or F6 application. | F7 | n/a | S | Must |
| AC-S8A-21 | The F1, F2, F6 (S3) and S3b acceptance suites pass unedited. | n/a | n/a | S | Must |

## Responsive UI
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-S8A-22 | The Collections page (bucket overview and queue) and the case page (contact log form, promise to pay, the rule refusal in words) work at phone and desktop widths, show "Simulated", the navigation lists Collections only for the Collections role (cosmetic; the API enforces AC-S8A-18), and a user of another role who opens a Collections page sees a clear "not allowed" message with no data. | LND-CLX-004 | Mechanics responsive application | Screen model and component tests; layout check at 375, 768, 1280, 1920 and 2560 px against the real API (docs/ui-checks/layout-check.md), run by hand | Should |

## Deferred (whole requirements, not built, not partly built)
- LND-CLX-002 collection strategies, LND-CLX-003 reminders (needs S7 notifications), LND-CLX-005 restructuring and settlement with LND-SS-007 (F7 step 3), LND-CLX-006 agency assignment, LND-CLX-008 write-off and recovery (F7 step 4), LND-CMP-009 fair-collection scripts and complaint logging: all stay Deferred in ROADMAP.md.
- Not requirements of this slice, named so nobody assumes them: a configuration editor with maker-checker (S9; v1 is seeded), collector assignment (the PRD defines no rules), read-only queue views for Credit Risk and Compliance and team-lead views (PRD roles matrix, a later role slice), any borrower login or new top-level app.
