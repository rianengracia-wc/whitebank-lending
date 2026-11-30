# F1 Auto-approved personal loan (Maria Santos, PHP 150,000)

Priority: Must = required by the Mechanics doc; Should = cut first if time runs short.

Slice: S1 (S3 adds ramon/outage cases). Source: PRD F1, 6.2, 7.1, 7.2, 6.6, 9.1.
Citation keys: `CH-n.m` = Mechanics "Required Application Capabilities" item; `ES-n` = Engineering Standards item; `LND-*` = PRD.
Tests are named with the AC id. Every AC needs a success, an invalid-input and an unauthorized test where marked (S = success, I = invalid, U = unauthorized).
All bureau, KYC/AML, core and disbursement behavior is SIMULATED (LND-IH-007).

## Access and login
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-F1-01 | A seeded user (loan officer, approver, loan ops, loan ops supervisor) can sign in with demo credentials and receives only their role's permissions. | LND-PLT-001 | CH-1.1 | S, I (bad password) | Must |
| AC-F1-02 | Every API route except the open health probe (GET /health, ADR-003 R1) rejects a missing or invalid token with 401. | LND-NFR-009 | CH-1.2, ES-1 | U | Must |
| AC-F1-03 | A role calling an endpoint outside its permissions gets 403 and nothing changes (loan officer cannot approve or book, approver cannot book, loan ops cannot recommend or approve). | LND-CMP-011 | CH-1.2, ES-1 | U | Must |

## Application intake
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-F1-04 | A loan officer creates an application for a seeded applicant against the seeded personal loan product; it is saved with status Submitted and survives a refresh or re-read. | LND-INT-005 | CH-2.1, CH-2.3 | S | Must |
| AC-F1-05 | An amount below or above the product limit is rejected with a field-level error and no record is created. | LND-PC-002 | CH-2.2, ES-1 | I | Must |
| AC-F1-06 | A tenor outside the product limit is rejected with a field-level error. | LND-PC-002 | CH-2.2 | I | Must |
| AC-F1-07 | An application missing a required field, or without all three consents recorded (credit check, data processing, terms; each stored with timestamp, terms version and channel), is rejected; a test covers each missing consent. | LND-INT-006 | CH-2.2 | I | Must |
| AC-F1-08 | Only a loan officer can create an application. | LND-INT-005 | CH-1.2 | U | Should |
| AC-F1-09 | A second open application by the same applicant for the same product is rejected as a duplicate. | LND-INT-007 | CH-2.2 | I | Should |
| AC-F1-10 | The application stores the rule-set version in force at creation and keeps it even if a newer version is later seeded. | LND-PC-006 | ES-3 | S | Must |

## Decisioning
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-F1-11 | Knockout rules (age limits, sanctions flag, existing default, debt-to-income cap) run before any score; a knockout stops scoring and declines. | LND-DEC-002, 7.1 | CH-3.1 | S, one test per rule | Must |
| AC-F1-12 | Maria's simulated bureau data passes all knockouts, scores 742 (grade A) on the cold-start scorecard, and the application is auto-approved. | LND-AIS-004, LND-DEC-005 | CH-3.2 | S | Must |
| AC-F1-13 | The scorecard maps scores to auto-approve, refer or auto-decline using the band thresholds and the max auto-approval amount; boundary scores are tested on both sides. | LND-DEC-005 | CH-3.2 | S, boundary | Must |
| AC-F1-14 | Every decline and referral carries at least one readable reason code; the borrower-facing text never shows the score or internal rule names. | LND-DEC-007, LND-CMP-007 | CH-3.3, ES-6 | S | Must |
| AC-F1-15 | Each decision creates one immutable decision record holding inputs snapshot, rule-set version, scorecard version, rule results, score, band, reason codes, outcome and the "simulated" label. | LND-NFR-011, 7.1 | CH-3.4, ES-3 | S | Must |
| AC-F1-16 | Re-running the stored inputs against the stored versions reproduces the same outcome and score. | LND-NFR-011 | CH-3.4, ES-3 | S | Must |
| AC-F1-17 | A decision record cannot be updated or deleted through any endpoint. | LND-CMP-010 | CH-3.4 | U | Should |

## Offer acceptance and booking
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-F1-18 | An auto-approved application shows an offer (amount, tenor, rate) and can be marked accepted; acceptance is recorded as simulated e-sign (A9). | LND-WF-009, LND-DOC-005 | CH-5.1 | S | Must |
| AC-F1-19 | Loan ops prepares a booking for an accepted application; the case moves to Pending booking approval and no loan account exists yet. | LND-BKG-001 | CH-1.3, CH-5.1 | S | Must |
| AC-F1-20 | Booking cannot be prepared for an application that is not approved and accepted. | LND-BKG-001 | CH-5.4, ES-4 | I | Should |
| AC-F1-21 | The loan ops supervisor approves the booking; the same user who prepared it is refused (maker-checker). | LND-WF-005 | CH-1.3 | U | Must |
| AC-F1-22 | On approval the simulated core creates a loan account and an exact schedule; the application becomes Booked and holds the core account reference. | LND-BKG-002, P2 | CH-5.1 | S | Must |
| AC-F1-23 | The schedule sum equals principal plus total interest to the centavo; the documented rounding rule (A5) is applied and the last installment absorbs the residual. | LND-BKG-002 | CH-5.2, ES-2 | S, several amounts/tenors | Must |
| AC-F1-24 | All money is stored as decimal and returned by the API as decimal strings; no float arithmetic on money. | ADR-001 R1 | ES-2 | S | Must |
| AC-F1-25 | A simulated disbursement record is created with the account; case status, decision record, loan account, schedule and disbursement agree on amount and application id. | LND-BKG-003 | CH-5.4, ES-4 | S | Must |
| AC-F1-26 | Repeating the booking approval with the same idempotency key returns the original result and creates no second account or disbursement. | LND-BKG-004, ADR-001 R3 | CH-5.3, ES-5 | S, concurrent | Must |
| AC-F1-27 | Repeating with a different key for an already booked application is refused. | LND-BKG-004 | CH-5.3 | I | Should |

## Case history and outcomes
| ID | Criterion | PRD | Challenge | Tests | Priority |
|---|---|---|---|---|---|
| AC-F1-28 | Every state change appends a history entry with actor, action, timestamp and before/after status; entries cannot be edited. | LND-WF-011 | CH-5.4 | S | Must |
| AC-F1-29 | The case view shows a plain status (Auto-approved, Referred, Declined, Offer accepted, Pending booking approval, Booked) and consequential actions (submit application, accept offer, prepare booking, approve booking) ask for confirmation before execution. | LND-WF-006 | ES-6 | UI test | Must |
| AC-F1-30 | API errors use RFC 9457 bodies with a human-readable detail; the UI shows them. | Port Kit stack | ES-6 | I | Should |
| AC-F1-31 | No log line contains tokens, passwords or applicant personal data. | AGENTS.md | ES-8 | inspection + test | Should |
| AC-F1-32 | The screens used in this flow (sign-in, application form, case view, booking) are usable at phone and desktop widths without horizontal scrolling or hidden actions. | Mechanics responsive application | CH-2, ES-6 | UI test at two widths | Should |
