# Booking reconciliation report (S6c)

Priority: Must = the slice does not ship without it; Should = cut first if time runs short.

Slice: S6c. Source: PRD LND-BKG-005, "Booking failure handling with a visible exception queue and reconciliation report" (PRD section 6.6, P1). The exception queue (Booking failed queue) is built in S3; this slice builds the rest of the requirement, the reconciliation report. Briefing material read: `WhiteBank Lending PRD.md` in the project-challenge references (the only mention of reconciliation is that line and the journey table that points CH-5 and ES-4 at BKG-001 to BKG-005; the prototype in out-of-reference shows a "Reconciliation · today" card with counts only, and is a behaviour reference, not a design).
Keys as in f1-auto-approve.md. S/I/U = success / invalid input / unauthorized test required. AC ids use the S6C prefix.
The report is read-only, GET-only, for loan ops and the supervisor, shown on the Booking failed screen of the staff console, and runs over our own stored records. Nothing here changes AC-F1-*, AC-F2-*, AC-S3-*, AC-S2B-* or AC-RPT-* behaviour, the booking or the retry.
Everything in the report is SIMULATED (the core, the disbursement and the schedule are simulators, ADR-002): the response and the screen say so, and say it is a check of our own records and not a comparison with the core.

Scope rule: this slice has one requirement and builds it completely (backend rules, role guard, the screen, a test per criterion). What is dropped is dropped whole and named under Deferred and in docs/deferrals.md. A read-only report writes nothing, so it has no case-history entry to add.

## Definitions the tests rely on (assumption A-S6C-1 in docs/assumptions.md, with A-S6C-2 and A-S6C-3)
- **The report is a per-case consistency check over our own records.** The simulated `CorePort` has no list or read method, so the report does not ask the core anything and the port is not extended. "Core records" here means the simulator's own tables that the adapters write (loan account, schedule rows, disbursement), read through the database as the loan screen already does.
- **A booking case** is an application that has a booking request, a loan account or a disbursement, or whose status is Pending booking approval, Booking failed or Booked. Every booking case is checked; the report says how many.
- **The checks**, each with a code that appears in the finding:
  - `BOOKED_NO_ACCOUNT`: status Booked and no loan account.
  - `ACCOUNT_BEFORE_BOOKED`: a loan account, schedule or disbursement exists and the status is not Booked (for example the core committed and the reply was lost: Booking failed with an account in the core).
  - `TERMS_MISMATCH`: the loan account principal or tenor differs from the offered amount or tenor of the application.
  - `SCHEDULE_MISMATCH`: the schedule is missing, has a number of rows other than the tenor, instalments that do not total the account's total paid, principal rows that do not total the principal, or a last balance other than "0.00".
  - `DISBURSEMENT_MISMATCH`: a Booked case has no disbursement, or its amount differs from the principal, or its account number differs from the loan account's.
  - `BOOKING_REQUEST_MISMATCH`: the booking request does not fit the status: Booked without an approved request or with a request whose loan account number differs from the account; Booking failed without a failed request; Pending booking approval without a pending request.
  - `DECISION_MISMATCH`: no decision record for the case; the decision record outcome is decline on a Booked case; the requested amount or tenor in the decision record differs from the application's; or the record's outcome is refer and no approval with outcome approved exists on a Booked case.
- A case with no finding is consistent. A case with findings is listed once with every finding it has, each with its code, a plain sentence and the expected and found values (money as decimal strings).
- **Booking failed summary:** the cases that have a "Booking failed" entry in the case history (the entry is written once when a booking first fails and never changes). Each carries its attempts and last failure reason from the booking request, and its retry outcome: `still_failed` (status Booking failed) or `booked_after_retry` (status Booked); any other status is `other` with the status named.
- Amounts are decimal strings with 2 digits, summed with decimal.js. Counts are integers.
- Route `GET /queues/booking-reconciliation`, loan ops and the supervisor, next to `GET /queues/booking-failed`.

## Reconciliation report (LND-BKG-005)
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S6C-01 | After Maria's loan is booked through the API the report lists no mismatch, counts her as checked and consistent, and `mismatches` is empty. The same holds for Joel's counter-offer booking (the loan is on the approved terms). | LND-BKG-005, LND-BKG-002 | S | Must |
| AC-S6C-02 | A Booked application with no loan account is reported as `BOOKED_NO_ACCOUNT`, and a Booked case whose loan account number does not match its booking request as `BOOKING_REQUEST_MISMATCH`. | LND-BKG-005 | S | Must |
| AC-S6C-03 | A loan account or disbursement that exists while the application is not Booked is reported as `ACCOUNT_BEFORE_BOOKED`. With the core switch at failure after commit, the booking ends Booking failed with the account in the core and the report lists it; after the retry books it, the finding is gone (AC-S3-12). | LND-BKG-005, LND-BKG-004 | S | Must |
| AC-S6C-04 | A loan account whose principal or tenor differs from the offered amount or tenor is reported as `TERMS_MISMATCH` with the expected and found values; a counter-offer case compares against the approved terms, not the request. | LND-BKG-005, LND-BKG-002 | S | Must |
| AC-S6C-05 | The schedule is checked exactly: missing schedule, a row count other than the tenor, instalments not totalling the total paid, principal rows not totalling the principal, or a last balance other than "0.00" each give `SCHEDULE_MISMATCH`. A one-centavo difference is caught and a correct schedule is not flagged (no float, no tolerance). | LND-BKG-005, LND-BKG-002 | S | Must |
| AC-S6C-06 | A Booked case with no disbursement, or a disbursement whose amount differs from the principal or whose account number differs from the loan account's, is reported as `DISBURSEMENT_MISMATCH`. | LND-BKG-005, LND-BKG-003 | S | Must |
| AC-S6C-07 | A booking request that does not fit the status is reported as `BOOKING_REQUEST_MISMATCH`: Booked without an approved request, Booking failed without a failed request, Pending booking approval without a pending request. | LND-BKG-005, LND-BKG-004 | S | Must |
| AC-S6C-08 | A decision record problem is reported as `DECISION_MISMATCH`: none for the case, a decline outcome on a Booked case, a requested amount or tenor that differs from the application, or a refer outcome on a Booked case with no approved approval. | LND-BKG-005, LND-NFR-011 | S | Must |
| AC-S6C-09 | A case with several problems is listed once with every finding, each with code, plain sentence, expected and found; the list is in a fixed order (oldest case first, then id) so two reads of unchanged data give the same body. | LND-BKG-005 | S | Must |
| AC-S6C-10 | The report summarises the Booking failed cases and their retry outcome: cases that ever failed, still failed, booked after retry, and per case its attempts, last failure reason and outcome. A case that failed, was retried and booked counts as `booked_after_retry`; a retry that fails again stays `still_failed` with its attempts raised. | LND-BKG-005, LND-IH-003 | S | Must |
| AC-S6C-11 | With no booking case the report answers 200 with zero counts and empty lists, never an error; with only consistent cases `mismatches` is empty and the summary says so. | LND-BKG-005 | S | Must |
| AC-S6C-12 | The report writes nothing: row counts, `updated_at` and the case history are the same before and after reading it, repeated reads give the same body apart from `generatedAt`, and the expiry sweep is not run by it. | LND-BKG-005 | S | Must |
| AC-S6C-13 | The body says `simulated: true` and states that it checks our own stored records and not the core. It carries the application id, status, the applicant name and the findings only, and the name is what the Booking failed queue already shows to the same two roles (critique at the UI gate, P1: a bare id cannot be recognised): no account holder, idempotency key, note or user name appears. |  LND-IH-007, LND-CMP-011 | S | Must |

## Access
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S6C-14 | Loan ops and the loan ops supervisor can read the report; the loan officer, approver, compliance, collections, demo operator, credit risk manager and tenant administrator get 403, and no token gets 401. No role gains or loses an action: the route reuses `view_booking_failed_queue`, and `view_reports` stays with the supervisor (A47). | LND-CMP-011, LND-BKG-005 | U | Must |
| AC-S6C-15 | The route accepts GET only; POST, PUT, PATCH and DELETE are rejected and no booking, loan account, schedule or disbursement changes. | LND-BKG-005 | U | Should |

## Screen
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S6C-16 | The Booking failed screen shows a Reconciliation section under the queue, for the two roles that can open that screen: the "Simulated" label and the sentence that it checks our own records, the counts (checked, consistent, with differences), the cases with differences each with its findings in plain words and a link that opens the case, and the Booking failed summary with attempts, last failure reason and retry outcome. It has its own loading, empty ("No differences found") and error states, so a failing report never hides the queue and a failing queue never hides the report. No button changes data. It works at phone and desktop widths with no horizontal scrolling. | LND-BKG-005 | Screen model and component tests; layout check at 375, 768, 1280, 1920 and 2560 px against the real API (docs/ui-checks/layout-check.md), run by hand | Must |

## Non-regression
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S6C-17 | The booking, the retry, the Booking failed queue, the idempotency and the maker-checker behave as before: the F1, F2 and F6 (S3) acceptance suites, `booking-failure.spec.ts`, the S3b and s10a suites pass unedited, except that the route lists and the screen mock default that enumerate routes gain the new entry. No migration and no change to the core port. | F1, F2, F6 | S | Must |

## Deferred (whole requirements, not built, not partly built)
- Comparison against the core: the simulated `CorePort` has no list or read method, so a real reconciliation (our records against the core's) cannot be made, and the port is not extended in this slice. The report is a consistency check of our own records and says so. A real core adapter would add a read or statement method on the port and compare against it; named in docs/deferrals.md.
- Repair actions: marking a difference resolved, re-booking, correcting a record or writing off a mismatch. The report is read-only; the retry that already exists stays the only way to repair a Booking failed case.
- A scheduled or daily reconciliation run, stored report history, alerts, CSV or PDF export, regulatory extracts (LND-RPT-006, LND-RPT-007), a date range filter and paging (the simulated data is small), per-tranche checks (LND-BKG-006, P2), and a split-disbursement check (LND-BKG-003 covers the borrower's account only).
- Read access for other roles (the PRD names no reconciliation role; loan ops and the supervisor work booking, A41).
