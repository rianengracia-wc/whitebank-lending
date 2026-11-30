# Deferrals

What the MVP does not build, and why. Everything below is a whole requirement left out, never a half-built one (rule in [PLAN.md](PLAN.md)). Requirement IDs and phases: [ROADMAP.md](ROADMAP.md). Built slices and their status: [STATUS.md](STATUS.md). All external services stay simulated.

## Left out of slices that were built (whole requirements)

| Requirement | From slice or phase | Why not built |
|---|---|---|
| Consent text editor under maker-checker | S10b, S9 | Needs the configuration editor (S9 rest) |
| Data subject requests, retention (LND-CMP-004) | S10b, S10 | A separate requirement; no time |
| Regulatory extracts (LND-RPT-007); the PRD has no separate consent report, and consent records for Compliance are built in S10b | S10 | Reports beyond S10a: no time |
| OCR extraction from valid IDs and bank statements (rest of LND-DOC-002, Partial) | S5b | S5b reads proofs of income only; the other types need ID and statement parsers (bank statement analysis is LND-DOC-007) |
| F3 branch-assisted application, loan calculator and the officer confirming the verified figure | S5b, S5 | Needs the assisted-application flow (S5 rest); the mismatch is flagged and the officer works it through the S2 referral flow |
| Configurable income-mismatch tolerance and referral-trigger configuration (clause of LND-DEC-006) | S5b | The 10% tolerance is a code constant; making it rule-set configuration needs the configuration editor |
| Seeded F3 persona (Liza Navarro) | S5b | The persona suites stay unchanged; the demo uploads a synthetic payslip with the marker line to Maria's case |
| Upload from borrower apps (clause of LND-DOC-001, Partial) | S5a | Needs a borrower app and login; the staff upload is built |
| Checklist configuration (clause of LND-PC-004, Partial) | S5a | Needs the admin console and maker-checker; the checklist is seeded and pinned per case |
| Versioning of all configuration: products, workflows, templates (LND-PC-005) | S9a, S9 | Those configuration types have no editor in the MVP, so there is nothing to version; the draft, review, publish and rollback pattern is built for rule sets under LND-DEC-003 |
| Reminders (LND-CLX-003), restructuring (LND-CLX-005, LND-SS-007), write-off (LND-CLX-008), fair collection and complaint logging (LND-CMP-009), collection strategies (LND-CLX-002), agency assignment (LND-CLX-006, P2) | S8a | Reminders need notifications; the rest are further collections requirements. Booked loans into collections was built as S8b; the collections performance report is built in S10c |
| Repayment or "mark installment paid" simulation, so a booked loan can cure through the feed; showing the collection case on the application screen (it would change F1 and F2 screens and tests) | S8b | The simulated core has no payments; the demo operator can only mark an installment missed. The case links back to the application, but the application screen is untouched |
| Portfolio quality report (LND-RPT-004): vintage curves, delinquency roll rates, non-performing loan ratio | S10c | Needs data the system does not hold: an origination month per loan, a bucket snapshot per feed load and the whole portfolio balance (the feed lists delinquent loans only; booked loans reach collections in S8b). Building it now would invent the figures |
| Comparison against the core (the other half of LND-BKG-005 reconciliation), repair or resolve actions on a difference, a scheduled or daily reconciliation run, stored report history, alerts, CSV or PDF export, a date range and paging, tenant predicate, read access for other roles | S6c | The simulated CorePort has no list or read method and is not extended, so the report checks our own records and says so; a real core adapter would add a read method and compare against it. A repair would need its own maker-checker and history design, and the existing retry stays the only repair for a Booking failed case. The simulated data is small, so the report reads all booking cases in one snapshot; paging, a range and a tenant predicate come with real volume and multi-tenancy (S11) |
| Borrower-initiated withdrawal and offer acceptance in a borrower app, expiry notifications, an editor for the offer validity setting, reminders before expiry, time limits on application stages (inactivity expiry) | S2b | Part of S7 (borrower app, login, notifications) and of the S9 configuration editor. S2b builds the staff side of LND-WF-012 whole: the loan officer records a withdrawal, the validity is a seeded, versioned rule-set value |

| Holiday calendar editor under maker-checker (a clause of LND-PLT-005, Partial); Islamic and local holidays; business hours inside a day; per-team or per-product calendars; SLA breach alerts and SLA targets for stages other than referral (LND-WF-003 stays Partial) | S9c | The calendar is seeded, versioned and append-only, and a new version is a migration, because the editor needs the S9 configuration editor. Islamic holidays are set by proclamation each year. A business day here is a whole calendar day. Installment due dates (the core, ADR-001) and the offer validity (calendar days, S2b) are not moved |

## Not started (phases or groups)

| Group | Requirements | Why not built |
|---|---|---|
| Borrower channels (S7) | Borrower application journey, status tracker, offer acceptance, dashboard, repayment, statements, notifications, save and resume, lead capture | Needs a borrower app (`apps/web` stays empty), borrower login and a borrower role. The staff console covers the scored flows. Offer acceptance stays simulated (A9) |
| Notifications (LND-NTF-001 to 003) | Borrower and staff notifications, delivery log | Part of S7. A simulated, in-app version is possible later |
| Assisted and file intake (S5 rest) | F3, F4: branch-assisted application, email and file bundle intake, loan calculator | Not needed for F1, F2 or F6 |
| Secured home loan (S6) | F5: collateral, LTV, credit committee, e-sign, staged third-party disbursement | A whole new flow, and it needs documents first |
| Configuration and models (S9 rest) | Rule editor UI, shadow mode, champion/challenger (LND-DEC-009), model registry, drift, fairness testing, kill switch, tenant models, feature flags, provider selection | Too large; the cold-start scorecard stays |
| Reports and compliance (S10 rest) | Portfolio quality report (LND-RPT-004, see above), scheduled exports, bureau submission files, privacy and retention | Needs data the system does not hold or has no demo value in the time |
| Phase 2 and production (S11) | Multi-tenancy, availability, security hardening, containers (LND-NFR-015) | Production work, out of scope for the MVP |
| e2e Playwright for F1 and F2 | Optional (P2) | The real-API walkthroughs and the acceptance suites cover the same ground |
| Demo page buttons for the other simulator modes (timeout, malformed, failure after commit), for KYC/AML, the delinquency feed, virus scan and OCR, a custom call count, a per-switch clear, live polling of the switch state, a re-arm or disabled state for an armed button, a separate "Cleared" message, and a shorter page intro with lighter section weight (the last three are critique P2 and P3 findings, seen and left on purpose) | S12a | The demo needs two failures (core and bureau, 3 calls); the rest stay reachable through `PUT /dev/simulators/{name}` |

## How to read this

- A row here is a decision, not an omission: the design notes cite this file for "explicit deferrals" and must match it.
- A deferral moves out of this file when its slice merges.
