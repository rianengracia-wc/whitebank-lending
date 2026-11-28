# S3 Hardening: failure handling, sanctions decline, negative tests (S3)

Priority: Must = required by the Mechanics doc; Should = cut first if time runs short.

Slice: S3. Source: PRD F6 (Ramon Cruz, PHP 50,000), LND-IH-003, LND-IH-007, LND-IH-009, LND-BKG-004, LND-BKG-005, LND-CMP-005, LND-NFR-002, 003, 005; Mechanics 6.1.
Keys as in f1-auto-approve.md (CH-n.m, ES-n). AC ids use the S3 prefix (this is slice S3; the PRD flow F3, assisted intake, is S5). All services SIMULATED (LND-IH-007).
S/I/U = success / invalid input / unauthorized test required. Module tag is the PRD module the behavior belongs to.
Not repeated here, already covered: loan officer cannot approve (AC-F2-16), approver cannot book (AC-F1-03), booker cannot approve own booking (AC-F1-21), amount, tenor, consent, duplicate (AC-F1-05..09), recommendation reason and limits (AC-F2-09, 10, 15), second key on booked application (AC-F1-27).

## Bureau failure routes to referral
| ID | Module | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|---|
| AC-S3-01 | IH | With the bureau outage switch on, Maria's application is Referred with trigger "bureau unavailable", not Declined, and no score is computed. | LND-IH-003, LND-DEC-006 | CH-6.1, ES-9 | S | Must |
| AC-S3-02 | WF | The case history records the outage: actor system, action, reason "bureau unavailable", status before and after, and the "simulated" label. | LND-WF-011 | CH-6.1, CH-5.4 | S | Should |
| AC-S3-03 | NFR | The application is saved before any external check runs, so it still exists and can be re-read after an outage. | LND-NFR-005 | CH-6.1, ES-4 | S | Should |
| AC-S3-04 | NFR | A decision record is stored for the outage referral, marking the bureau as not consulted and holding versions and outcome. | LND-NFR-011 | CH-3.4, ES-3 | S | Should |
| AC-S3-05 | IH | A bureau call exceeding the timeout is retried up to the bounded limit (A21), then the case is Referred; the number of attempts is in the history. | LND-IH-003 | CH-6.1 | S | Should |
| AC-S3-06 | IH | A malformed bureau reply is treated as unavailable: the case is Referred, the API returns no 500, and the raw reply is stored with the check result. | LND-IH-007, LND-IH-004 | CH-6.1, ES-9 | S, I | Should |
| AC-S3-07 | IH | A transient failure that clears within the retry bound lets the normal decision proceed (Maria auto-approved) and the retry appears in the history. | LND-IH-003 | CH-6.1 | S | Should |
| AC-S3-08 | WF | An outage referral appears in the loan officer queue only, like any referral (AC-F2-04). | LND-WF-002 | CH-1.2 | S, U | Should |
| AC-S3-09 | CMP | If the simulated KYC/AML service is unavailable, the case is Referred, never auto-approved. | LND-IH-003, LND-CMP-005 | CH-6.1 | S | Should |

## Safe retry of booking
| ID | Module | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|---|
| AC-S3-10 | BKG | If the simulated core fails before committing (booking timeout switch), the application becomes Booking failed, appears in the exception queue, and no loan account, schedule or disbursement exists. | LND-BKG-005 | CH-5.3, CH-6.1 | S | Must |
| AC-S3-11 | BKG | Retrying a Booking failed application with the same idempotency key books it once: one account, one schedule, one disbursement, and case, decision and core records agree. | LND-BKG-004, ADR-001 R3 | CH-5.3, ES-4, ES-5 | S | Must |
| AC-S3-12 | BKG | If the core commits but the reply is lost (failure after commit switch), the retry finds the existing account and creates no second account or disbursement; status ends Booked. | LND-BKG-004 | CH-5.3, ES-5 | S | Must |
| AC-S3-13 | BKG | A retry for an application that is not Booking failed (Approved, Booked, Declined) is refused with a clear message and changes nothing. | LND-BKG-004 | CH-5.3 | I | Should |
| AC-S3-14 | WF | Every booking failure and retry appends a history entry with actor, attempt number, outcome and idempotency key reference. | LND-WF-011 | CH-5.4 | S | Should |
| AC-S3-15 | IH | Automatic booking retries stop at the bounded limit (A21); the case then stays Booking failed for manual retry. | LND-IH-003 | CH-6.1 | S | Should |

## F6 Ramon Cruz sanctions decline
| ID | Module | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|---|
| AC-S3-16 | CMP | Ramon's PHP 50,000 application gets a simulated sanctions hit; the knockout auto-declines it before any score, status Declined. | LND-CMP-005, LND-DEC-002 | CH-3.1, CH-3.2 | S | Should |
| AC-S3-17 | DEC | The decline carries a staff reason code for the sanctions knockout and borrower-safe text that shows no score, rule name or mention of sanctions (A24). | LND-DEC-007 | CH-3.3, ES-6 | S | Should |
| AC-S3-18 | CMP | The declined case is flagged read-only and escalated to the Compliance queue; no role can recommend, approve, edit or book it. | LND-CMP-005 | CH-1.3, ES-1 | S, U | Should |
| AC-S3-19 | CMP | The Compliance user (A20) can open the escalated case with the sanctions detail; other roles see only the status and borrower-safe reason. | LND-CMP-005, LND-CMP-011 | CH-1.2, ES-1 | S, U | Should |
| AC-S3-20 | DEC | A decision record is stored for the decline with inputs, versions, knockout result, reason codes, outcome and the "simulated" label. | LND-NFR-011 | CH-3.4 | S | Should |

## Unauthorized actions
| ID | Module | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|---|
| AC-S3-21 | BKG | Only loan ops can retry a failed booking; loan officer, approver and Compliance get 403 and nothing changes. | LND-CMP-011 | CH-1.2, ES-1 | U | Must |
| AC-S3-22 | WF | On a retried booking the preparer still cannot approve it (maker-checker holds after failure, extends AC-F1-21). | LND-WF-005 | CH-1.3 | U | Should |
| AC-S3-23 | BKG | The Booking failed exception queue is visible to loan ops and the supervisor only; others get 403. | LND-BKG-005, LND-WF-002 | CH-1.2 | U | Should |
| AC-S3-24 | IH | Simulator failure switches can be changed only by the demo operator (A23) and are refused when demo mode is off. | LND-IH-007 | ES-9, CH-1.2 | S, U | Should |

## Invalid input not covered by F1 or F2
| ID | Module | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|---|
| AC-S3-25 | PC | Money sent as a number, non-decimal string, or with more than two decimals is rejected with a field-level RFC 9457 error and no record is created. | LND-PC-002, ADR-001 | ES-1, ES-2 | I | Must |
| AC-S3-26 | BKG | A booking approval without an idempotency key, or with the same key and a different payload (A11), is rejected. | LND-BKG-004 | CH-5.3, ES-5 | I | Must |
| AC-S3-27 | WF | Acting on a case in the wrong state (recommend a non-referred case, approve a Declined case, mark an offer accepted before approval) returns 409 with a readable message. | LND-WF-005 | ES-1, ES-6 | I | Should |
| AC-S3-28 | INT | An application for an unknown applicant, or a request for an unknown application id, returns 404 or a field error and creates nothing. | LND-INT-002 | CH-2.2 | I | Should |
| AC-S3-29 | IH | An unknown switch name or mode is rejected with a field-level error and the current switch state is unchanged. | LND-IH-007 | ES-9 | I | Should |

## Conformance and timing
| ID | Module | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|---|
| AC-S3-30 | IH | One conformance suite per port (bureau, KYC/AML, core) runs against its simulator, including outage, timeout and malformed modes; a real adapter would run the same suite. | LND-IH-009 | CH-6.2, ES-9 | S | Should |
| AC-S3-31 | NFR | A local timing assertion shows the API under 500 ms p95 on the main read and write endpoints; no load test (A25). | LND-NFR-002 | CH-6.2 | S | Should |
| AC-S3-32 | NFR | A local timing assertion shows an automated decision under 60 s p95; no load test (A25). | LND-NFR-003 | CH-6.2 | S | Should |

## Responsive UI
| ID | Module | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|---|
| AC-S3-33 | PLT | The Booking failed queue, retry action and escalated read-only case view are usable at phone and desktop widths. | LND-WF-006 | Mechanics responsive application | UI test at two widths | Should |
