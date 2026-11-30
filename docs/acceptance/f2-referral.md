# F2 Referred thin-file applicant with counter-offer (Joel Reyes, PHP 200,000)

Priority: Must = required by the Mechanics doc; Should = cut first if time runs short.

Slice: S2 (S3 adds outage, F6). Source: PRD F2, 7.4, 6.3, LND-WF-004, LND-WF-005, LND-WF-009, LND-AIS-011.
Keys as in f1-auto-approve.md. Reuses AC-F1-01..03, 21..28 for login, role denial, booking and history. All services SIMULATED.
S/I/U = success / invalid input / unauthorized test required.

## Referral
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-F2-01 | Joel's simulated bureau returns a thin file; the referral trigger "thin file" sends the case to Referred (not declined) with score 612 (grade C). | LND-DEC-006 | CH-3.2 | S | Must |
| AC-F2-02 | A score inside the refer band, or an amount above the max auto-approval amount, also refers. | LND-DEC-005, 006 | CH-3.2 | S | Should |
| AC-F2-03 | The referred case carries reason codes and the named referral trigger. | LND-DEC-007 | CH-3.3, CH-4.1 | S | Must |
| AC-F2-04 | The referred case appears in the loan officer queue and not in approver or loan ops queues. | LND-WF-002 | CH-1.2 | S, U | Should |
| AC-F2-05 | A decision record is stored for the referral (same content as AC-F1-15). | LND-NFR-011 | CH-3.4 | S | Should |

## Case review
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-F2-06 | The loan officer's case view shows applicant data, rule results (pass/fail), score, reason codes, referral trigger and bureau summary. | LND-WF-006, 7.4 | CH-4.1 | S | Must |
| AC-F2-07 | Approver and loan ops can read their own queue's cases only; opening a case outside their role returns 403. | LND-WF-002 | CH-1.2, ES-1 | U | Must |

## Recommendation and override
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-F2-08 | The loan officer records a recommendation of approve, decline or counter-offer on a referred case; the case moves to Recommended. | LND-WF-006, 7.4 | CH-4.2 | S | Must |
| AC-F2-09 | Recommending PHP 120,000 over 36 months is accepted when within product limits; out-of-limit counter amounts or tenors are rejected. | LND-WF-009, LND-PC-002 | CH-4.2, ES-1 | S, I | Must |
| AC-F2-10 | A recommendation that differs from the automated outcome (referral recommended as approve/decline/counter) is rejected without a reason code and free-text rationale, and stored with them when given. | LND-AIS-011, 7.4 | CH-4.3 | S, I | Must |
| AC-F2-11 | Only a loan officer can recommend; approver and loan ops get 403. | LND-WF-005 | CH-1.2 | U | Must |

## Approval and authority
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-F2-12 | The approver approves a recommended case when the amount is within her authority limit (Rina Aquino, PHP 1,000,000); the counter-offer becomes the offer. | LND-WF-004 | CH-4.2 | S | Must |
| AC-F2-13 | An approval above the approver's limit is blocked with a clear message and the case is escalated (status Escalated, history entry). | LND-WF-004 | CH-4.2 | I, boundary at limit and limit+0.01 | Must |
| AC-F2-14 | The authority limit is read from seeded configuration, enforced in the API, and tested at the exact boundary. | LND-WF-004, P1 | ES-1 | S | Must |
| AC-F2-15 | The approver cannot approve a case without a recommendation, or a case she recommended herself (maker-checker on the override). | LND-WF-005 | CH-1.3 | I, U | Must |
| AC-F2-16 | The loan officer cannot approve, even their own recommendation; loan ops cannot approve. | LND-CMP-011 | CH-1.3, CH-1.2 | U | Must |
| AC-F2-17 | The approver may decline instead of approve; the decline carries reason codes and the borrower-safe text. | LND-DEC-007 | CH-4.2, ES-6 | S | Should |
| AC-F2-24 | A recommendation that differs from the automated outcome is marked as an override in the approver's queue and case view, showing its reason code and rationale. | LND-AIS-011, 7.4 | CH-4.3 | S | Should |

## Offer and booking
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-F2-18 | The counter-offer (PHP 120,000, 36 months) is shown as the offer and can be marked accepted (simulated acceptance, A9); it cannot be accepted before approval. | LND-WF-009 | CH-4.2, ES-6 | S, I | Must |
| AC-F2-19 | Booking uses the counter-offer terms, not the original request: loan account principal, tenor and schedule equal the approved terms. | LND-BKG-002 | CH-5.4, ES-4 | S | Must |
| AC-F2-20 | Maker-checker, exact schedule, idempotency and agreement checks of AC-F1-19..27 pass for the F2 case. | LND-BKG-004 | CH-5.1..5.4 | S | Must |
| AC-F2-21 | Case history shows every step across all four roles with actor and time, including the override reason. | LND-WF-011 | CH-5.4 | S | Should |
| AC-F2-22 | The referral SLA timer (target one business day) is displayed on the case as informational; breach alerts are not built (deferral). | LND-WF-003 | DL-1 | UI test | Should |
| AC-F2-23 | The screens used in this flow (queues, case view, recommendation, approval) are usable at phone and desktop widths without horizontal scrolling or hidden actions. | Mechanics responsive application | CH-4, ES-6 | UI test at two widths | Should |

## Deferred from PRD F2 (explicit)
Information request to borrower and bank statement analysis (F2 steps 3-4, LND-WF-007, LND-DOC-007), real e-signature (LND-DOC-005), credit committee.
