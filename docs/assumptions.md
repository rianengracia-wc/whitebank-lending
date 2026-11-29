# Assumptions

The brief is silent on these. Each applies where noted; the product owner confirms or changes them (see open questions in the analyst reply). Status: Proposed until confirmed.
All figures are synthetic.

| ID | Assumption | Applies to |
|---|---|---|
| A1 | One seeded personal loan product: PHP 20,000 to 500,000, tenor 6 to 60 months, 12.00% annual rate. | AC-F1-05, 06, 23 |
| A2 | Seeded applicants: Maria Santos (150,000, good file, score 742), Joel Reyes (200,000, thin file, score 612), Ramon Cruz (50,000, sanctions flag, S3). | F1, F2, F6 |
| A3 | Cold-start scorecard bands: score 700 and above auto-approve, 600 to 699 refer, below 600 auto-decline. Max auto-approval amount PHP 150,000 inclusive. The scorecard is a fixed, versioned, explainable points table over simulated bureau fields; it is not an AI model (LND-AIS-004). | AC-F1-12, 13; AC-F2-02 |
| A4 | Knockouts: age under 21 or over 65, sanctions flag, existing default, debt-to-income above 45%. Referral triggers: thin file, no bureau hit, amount above auto-approval maximum, score in refer band. | AC-F1-11 |
| A5 | Interest is reducing balance, monthly rate = annual / 12, level instalment rounded half-up to the centavo, interest per period rounded half-up, last instalment absorbs the residual so the schedule totals principal plus total interest exactly. Day-count and fees are ignored. | AC-F1-23 |
| A6 | One rule-set version is seeded (v1) with the scorecard, bands, knockouts and authority limits. It is pinned to each application and copied into each decision record. No editing UI; a v2 is only used in tests to prove pinning (LND-PC-005, 006). | AC-F1-10, 15 |
| A7 | Seeded users: Paolo Tan (loan officer), Rina Aquino (approver, limit PHP 1,000,000), Marco Bautista (loan ops, maker), Ella Reyes (loan ops supervisor, booking checker; the name the prototype uses for this role, the PRD names none), one extra approver with a low limit (PHP 100,000) to test the authority breach. Login is a demo password per user issued as a JWT; MFA and SSO are not built. | AC-F1-01, AC-F2-13 |
| A8 | Maker-checker rules: booking is prepared by loan ops and approved by the loan ops supervisor, never the same user. An override (a recommendation that differs from the automated outcome) is prepared by the loan officer and approved by the approver. Approver sign-off of a recommendation counts as the checker step. | AC-F1-21, AC-F2-15 |
| A9 | Borrower acceptance and e-signature are simulated: a staff action "mark offer accepted" records a labelled simulated acceptance. No borrower app, no documents. | AC-F1-18, AC-F2-18 |
| A10 | The simulated core is a separate adapter behind a port and has its own storage tables (account, schedule, disbursement), so the case, decision and core records can be checked for agreement. It exposes failure switches: bureau outage, booking timeout, booking failure after commit. | AC-F1-25, 26; S3 |
| A11 | Idempotency key is supplied by the client per booking request and stored with a unique constraint; a request fingerprint mismatch under the same key is rejected. Concurrency is limited to one database instance (row lock plus unique key); no distributed locking. | AC-F1-26 |
| A12 | Escalation of an over-limit approval just sets status Escalated and records history; no higher approver workflow is built. | AC-F2-13 |
| A13 | Duplicate means same applicant and same product with an application still open (not Declined or Booked). | AC-F1-09 |
| A14 | Tenant id is stored on every record with a single seeded tenant, per LND-NFR-007; no isolation logic. | All |
| A15 | Audit log and case history are the same append-only history table; immutability is by API design and a database rule against update/delete, not cryptographic tamper evidence. | AC-F1-28 |
| A16 | Money is NUMERIC(18,2) in PostgreSQL, decimal.js in code, decimal strings on the wire. | AC-F1-24 |
| A17 | Status vocabulary shown to staff: Submitted, Auto-approved, Referred, Recommended, Approved, Declined, Escalated, Offer accepted, Pending booking approval, Booked, Booking failed. | AC-F1-29 |
| A18 | CI runs lint, test and build only for packages touched by a diff; no deployment job, no seeded users in CI, no containers. Local Postgres is assumed available. | S0 |
| A19 | The prototype (kept outside the repo in ../whitebank-lending-references/out-of-reference/) is for understanding only and is not copied. | All |
| A20 | A Compliance user (Diane Yu per PRD F6) is seeded, read-only, sees AML escalations; the PLT-001 role list gains one role. | AC-S3-18, 19, 21 |
| A21 | Retry policy for external calls and automatic booking retries: up to 3 attempts with short backoff, per-call timeout configurable (2 s default); values are a proposal. | AC-S3-05, 15 |
| A22 | Manual retry of a Booking failed application is done by loan ops with the same idempotency key and needs no second checker approval, because the checker approval already exists. | AC-S3-11, 21, 22 |
| A23 | Simulator failure switches are set through a dev-only endpoint for a demo operator, enabled only by an environment flag. | AC-S3-24, 29 |
| A24 | Borrower-safe text for the sanctions decline is generic (no mention of sanctions) so the borrower is not tipped off; sanctions detail is for Compliance only. | AC-S3-17, 19 |
| A25 | NFR-002 and 003 are checked by a local timing assertion on the test database, not a load test. | AC-S3-31, 32 |

| A26 | The loan officer marks the offer accepted on the borrower's behalf (a simulated e-signature); there is no borrower app. | AC-F1-18 |
| A27 | The loan ops supervisor may also prepare a booking, so maker-checker (the preparer cannot approve) can be shown and tested with one user. | AC-F1-21 |
| A28 | Case visibility is minimal in S1: loan officers and approvers see every application; loan ops and the supervisor see only applications from Offer accepted onward; S2 extends this (AC-F2-07; superseded for approvers by A34). | access-control, AC-F2-07 |
| A29 | Cold-start scorecard v1 is a points table: base 580; bureau file full +60, thin -30, none -60; delinquencies in 12 months 0 +40, 1 +0, 2 or more -60; debt-to-income under 20% +30, 20% to 35% +10, over 35% to 45% -10; credit history 5 years or more +20, 2 to under 5 +10, under 2 +0; employment 3 years or more +12, 1 to under 3 +6, under 1 +0; grades A 720 or more, B 660 to 719, C 600 to 659, D under 600. Built so the PRD's example scores come out (Maria 742, Joel 612). | AC-F1-12, 13 |
| A30 | Maria Santos is seeded as age 36 (born 1990-03-14), monthly income 90,000.00, monthly obligations 16,200.00 (debt-to-income 18%), full bureau file, no default, 0 delinquencies in 12 months, 6 years of credit history and 5 years of employment; PHP 150,000.00 over 24 months (the tenor matches the prototype). | AC-F1-12 |
| A31 | The automated outcome of a referral is "refer", so every recommendation on a referred case departs from it: each carries a reason code from the seeded override list and a rationale of at least 10 characters. | AC-F2-10, AC-F2-24 |
| A32 | A thin file refers only after the knockouts pass and the score is at least 600; a thin file with a score under 600, or a knockout, still declines. Referral triggers are ranked thin file, amount above the limit, grey zone, and the first is the primary trigger. | AC-F2-01, AC-F2-03 |
| A33 | Escalated is terminal in S2: there is no higher authority or credit committee, and no return to the officer. It stays open for the duplicate-application check. | AC-F2-13 |
| A34 | An approver sees only applications that have a recommendation (this supersedes A28 for approvers); she sees her own authority limit and the headroom next to the action, and the loan officer does not. | AC-F2-07, AC-F2-12 |
| A35 | The referral SLA is a target of one business day (weekends and holidays are not modelled; LND-PLT-005 is deferred) shown with the elapsed time as information only; there are no breach alerts. | AC-F2-22 |
| A36 | An approver decline carries a reason code, a rationale and the borrower-safe decline text of that reason; the override reason codes are a seeded list (OV_MITIGATING_FACTORS, OV_RELATIONSHIP, OV_POLICY_EXCEPTION, OV_DATA_CORRECTION, OV_OTHER). | AC-F2-17 |
| A37 | One tenant (WhiteBank) from versioned seeded settings: locale only formats numbers and dates, UI text stays English, money uses three-digit grouping, fonts are not tenant-specific, and the settings have no editor. `GET /tenant-config` requires a sign-in (ADR-003 R1 is not amended), returns branding and formatting only, and the sign-in screen uses the default theme. Approver authority limits live in the pinned rule-set configuration (ADR-003 R3). | AC-PLT-01, AC-PLT-02, AC-PLT-07 |
| A38 | A counter-offer is limited by the product limits and the approver's authority limit only; it may exceed the requested amount (the approver sees both and decides). | Decided with the product owner in S2 (recommended default; revisit if the PRD caps it). |
| A39 | An Escalated case is terminal for the MVP: the approvals table holds one row per application and nothing re-opens it; a higher authority is not built (A33). An approver with no limit in the pinned rule set is refused with 403 and nothing is stored. | S2 review finding; listed in the design notes as a known limit. |
## Explicit deferrals against the PRD
Borrower apps and web/admin apps, collections, collateral, documents and OCR, e-signature, credit committee, information requests, bank statement analysis, notifications, reports, configuration editing UI, AI model, real AML list screening, multi-tenancy, MFA/SSO, deployment (held).
