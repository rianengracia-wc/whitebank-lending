# Roadmap

Every PRD requirement (139) sits in exactly one phase. MVP phases S0 to S4 are built for the challenge (deadline Tue 1 Dec 2026, 12:00 noon). S5 to S11 are documented; slices built early are listed under "Built early as MVP slices" below. Slice detail, parallelism and definition of done for S0 to S4: [PLAN.md](PLAN.md). Acceptance: [f1](acceptance/f1-auto-approve.md), [f2](acceptance/f2-referral.md), [f3](acceptance/s3-hardening.md). Assumptions: [assumptions.md](assumptions.md).

Status legend. MVP phases: **In** = built as written; **Partial** = built with the cut named in the note ("rest: Sn" says where the remainder is planned). Post-MVP phases: every row is **Deferred** (not built in the MVP); the note says whether it is planned in that phase or P2 / out of scope. A phase is done when its flow works end to end with tests, CI, docs and decisions finished. All external services stay SIMULATED (LND-IH-007) in every phase until a live provider is chosen.

## Phase summary

| Phase | Goal | Flow | Reqs | Type |
|---|---|---|---|---|
| S0 Skeleton | Scaffold, API health, DB connection, backoffice shell, CI | none (no seeded users, containers or deployment) | 2 | MVP |
| S1 F1 Maria | Application to booking, auto-approved | F1 | 34 | MVP |
| S2 F2 Joel | Referral, recommendation, authority limit, counter-offer, tenant branding and localisation | F2 | 8 | MVP |
| S3 Hardening | Outage to referral, safe booking retry, sanctions decline, negative tests | F6 + failure cases | 7 | MVP |
| S4 Deliverables | Design notes, AI evidence, e2e F1 and F2 if time allows | none (not PRD items) | 0 | MVP |
| S5 Assisted and file intake | Branch-assisted application with OCR and income mismatch; email and file bundle intake | F3, F4 | 7 | Post-MVP |
| S6 Secured home loan | Collateral, LTV, credit committee, documents, e-sign, staged third-party disbursement | F5 | 12 | Post-MVP |
| S7 Borrower channels | Borrower apps and APIs: info request, offer, status, dashboard, notifications; completes F2 steps 3 and 4 | F2 complete + SS | 18 | Post-MVP |
| S8 Collections | Delinquency, reminders, contact rules, promise to pay, restructuring, write-off | F7 | 9 | Post-MVP |
| S9 Configuration and models | Rule editor, publishing, test harness, shadow mode, model governance, kill switch | F8 | 22 | Post-MVP |
| S10 Reports and compliance | Reports, extracts, consent, privacy, related-party, bureau submission | none (reports) | 10 | Post-MVP |
| S11 Phase 2 and production | P2 items, multi-tenancy, availability, security, deployment | none | 10 | Post-MVP / Deferred |
| Total | | | 139 | MVP 51, post-MVP 88 |

## Post-MVP groups

| Group | Phases | Reqs |
|---|---|---|
| Next | S5, S6 | 19 |
| Then | S7, S8 | 27 |
| Later | S9, S10, S11 | 42 |
| Post-MVP total | S5 to S11 | 88 |

Check: 7 + 12 = 19; 18 + 9 = 27; 22 + 10 + 10 = 42; 19 + 27 + 42 = 88; MVP 51 + 88 = 139 (LND-PLT-003 moved from S11 to S2 on 2026-11-29 by the product owner). Verified by counting requirement rows (139) and checking no ID repeats.

Dependencies: S0 then S1 then S2 then S3; S4 alongside. Post-MVP: S5 and S6 need S2 (S6 also S5 documents); S7 needs S2; S8 needs S7 (notifications, restructuring request); S9 needs S2 and can run parallel to S5 to S8; S10 needs S1 to S3 data and is best after S8; S11 last.

## Built early as MVP slices (decision of 2026-11-29)

The product owner decided that later-phase requirements we build before the deadline count as MVP scope. Each extra slice is a cut of one phase, whole requirements only. The phase tables below keep their original status until the slice merges; the slice then moves its rows to In and records the change in [STATUS.md](STATUS.md).

| Slice | Phase | Requirements built | Planned next, not started |
|---|---|---|---|
| S10a | S10 | LND-RPT-001, 002, 003, LND-CMP-006 (merged) | |
| S9a | S9 | LND-DEC-003 | LND-PC-005 deferred whole |
| S9b | S9 | LND-DEC-004 | |
| S10b | S10 | LND-CMP-001 | |
| S5a | S5 | LND-PC-004, LND-DOC-001, 003, 006 | |
| S5b | S5 | LND-DOC-002 (Partial: proof of income only), LND-DEC-006 income-mismatch clause | |
| S10c | S10 | LND-RPT-005 (LND-RPT-004 dropped whole) | |
| S8a | S8 | LND-CLX-001, 004, 007 | |

What is not built, and why: [deferrals.md](deferrals.md).

## Per-module counts

| Module | Total | S0 | S1 | S2 | S3 | S5 | S6 | S7 | S8 | S9 | S10 | S11 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| PC | 9 | | 3 | | | 1 | 1 | 1 | | 3 | | |
| INT | 9 | | 4 | | | 2 | | 3 | | | | |
| WF | 12 | | 3 | 5 | | | 2 | 2 | | | | |
| DOC | 7 | | | | | 4 | 2 | 1 | | | | |
| COL | 6 | | | | | | 6 | | | | | |
| BKG | 6 | | 4 | | 1 | | | | | | | 1 |
| SS | 8 | | | | | | | 7 | 1 | | | |
| CLX | 8 | | | | | | | | 7 | | | 1 |
| RPT | 7 | | | | | | | | | 1 | 6 | |
| NTF | 3 | | | | | | | 3 | | | | |
| PLT | 6 | | 2 | 1 | | | | | | 3 | | |
| DEC | 9 | | 4 | 1 | | | | | | 3 | | 1 |
| AIS | 12 | | 4 | 1 | | | | | | 6 | | 1 |
| IH | 9 | | 4 | | 2 | | | | | 3 | | |
| NFR | 16 | 2 | 4 | | 3 | | | 1 | | 1 | | 5 |
| CMP | 12 | | 2 | | 1 | | 1 | | 1 | 2 | 4 | 1 |
| Total | 139 | 2 | 34 | 8 | 7 | 7 | 12 | 18 | 9 | 22 | 10 | 10 |

Module totals match the PRD: PC 9, INT 9, WF 12, DOC 7, COL 6, BKG 6, SS 8, CLX 8, RPT 7, NTF 3, PLT 6, DEC 9, AIS 12, IH 9, NFR 16, CMP 12 = 139. INT has no 008 or 009 in the PRD (INT-001 to 007, 010, 011).

## S0 Skeleton (MVP, 2)

| ID | Module | Requirement | Status | Note |
|---|---|---|---|---|
| LND-NFR-012 | NFR | Centralised logging, metrics, tracing | Partial | Structured logs with request id and health endpoint only; no metrics, tracing or dashboards. Rest: S11. |
| LND-NFR-016 | NFR | API-first, modular services | Partial | Monorepo packages with ports in packages/contracts; no independently deployable modules. Rest: S11. |

## S1 F1 Maria (MVP, 34)

| ID | Module | Requirement | Status | Note |
|---|---|---|---|---|
| LND-PC-001 | PC | Create loan products referencing a core product | Partial | One seeded product (A1); no configurator UI. Rest: S9. |
| LND-PC-002 | PC | Amount and tenor ranges, pricing grids, fees | Partial | Amount and tenor limits enforced; one flat rate, no grids or fees. Rest: S9. |
| LND-PC-006 | PC | In-flight applications pinned to config version | In | Rule-set version pinned (A6). |
| LND-INT-002 | INT | Pre-fill known customer data from core | Partial | Seeded applicant read through the simulated core port. |
| LND-INT-005 | INT | Staff-assisted intake, same rules as digital | Partial | Loan officer form and API for seeded applicants; no walk-in new customers or branch officer. Rest: S5. |
| LND-INT-006 | INT | Explicit consent capture with timestamp, version, channel | In | Consent required to submit; granular management is CMP-001 (S10). |
| LND-INT-007 | INT | Duplicate application detection | In | Same applicant and product, open application (A13). |
| LND-WF-001 | WF | Configurable workflow stages per product | Partial | Fixed status set (A17). Rest: S9. |
| LND-WF-005 | WF | Maker-checker on configured actions | Partial | Booking in S1, override in S2; seeded action list, not configurable. Rest: S9. |
| LND-WF-011 | WF | Full activity history with before and after | In | Append-only history (A15). |
| LND-BKG-001 | BKG | Pre-booking checklist | Partial | Approved and accepted only; no conditions precedent or signed documents. Rest: S6. |
| LND-BKG-002 | BKG | Create loan account in core, store reference | In | Simulated core adapter, exact schedule (A5). |
| LND-BKG-003 | BKG | Disbursement incl. third party and split | Partial | Simulated disbursement to borrower account only. Rest: S6. |
| LND-BKG-004 | BKG | Idempotent booking | In | Idempotency key plus unique constraint (A11); retry test in S3. |
| LND-PLT-001 | PLT | Reuse backoffice identity, roles, SSO, MFA | Partial | Demo password JWT, seeded roles (A7); no SSO or MFA. Rest: S11. |
| LND-PLT-004 | PLT | Immutable audit log, searchable by compliance | Partial | History table is the audit log (A15); no compliance search screen. Rest: S10. |
| LND-DEC-001 | DEC | No-code rules editor | Partial | Seeded rule set (A6), no editor. Rest: S9. |
| LND-DEC-002 | DEC | Rule types: knockout, warning, referral, derived, pricing | Partial | Knockouts, referral triggers, DTI derived variable; no warning or pricing adjustment. Rest: S9. |
| LND-DEC-005 | DEC | Decision bands per product | In | Seeded bands and max auto amount (A3). |
| LND-DEC-007 | DEC | Standard reason codes on declines | In | Staff and borrower-safe text. |
| LND-AIS-001 | AIS | Scoring service: score, grade, PD, terms, reasons, under 2 s p95 | Partial | Scorecard behind a scoring port returns score, grade, reasons; no PD or terms, latency not measured. |
| LND-AIS-002 | AIS | Features from bureau, application and core data | Partial | Simulated bureau and application fields only. Rest: S9. |
| LND-AIS-003 | AIS | Explainable score, borrower-safe reasons | In | Points table gives per-decision contributions. |
| LND-AIS-004 | AIS | Cold-start mode | In | Fixed versioned scorecard (A3); not an AI model. |
| LND-IH-001 | IH | Adapter framework, one contract per category | Partial | Ports for bureau, KYC/AML, core, disbursement in packages/contracts; other categories with their phase. |
| LND-IH-004 | IH | Raw request and response logging, masked | Partial | Raw simulated responses stored with the check result; no masked UI, no retention policy. Rest: S10. |
| LND-IH-007 | IH | Simulated provider per adapter, with failure modes | Partial | Deterministic personas; outage and timeout switches added in S3. |
| LND-IH-008 | IH | Provider mode simulated, sandbox or live | Partial | Fixed simulated mode; labelled in decision record, history and UI; no switch. |
| LND-NFR-007 | NFR | Tenant id on every record, settings as config | In | Phase 1 part only (A14). Isolation: PLT-002 (S11). |
| LND-NFR-008 | NFR | Encryption, field-level encryption, vault | Partial | Hashed passwords, secrets from environment, no PII or secrets in logs; TLS by hosting, no field encryption. Rest: S11. |
| LND-NFR-009 | NFR | RBAC and ABAC, MFA | Partial | Backend RBAC and amount-based authority; no branch or product ABAC, no MFA. Rest: S11. |
| LND-NFR-011 | NFR | Decisions reproducible | In | Decision record with inputs and versions; replay test. |
| LND-CMP-010 | CMP | Tamper-evident audit trail | Partial | Append-only, DB trigger against update and delete; no hash chain. Rest: S10. |
| LND-CMP-011 | CMP | Segregation of duties | In | Role design plus maker-checker. Compliance screen: S10. |

## S2 F2 Joel (MVP, 8)

| ID | Module | Requirement | Status | Note |
|---|---|---|---|---|
| LND-WF-002 | WF | Work queues by role, branch, product, priority | Partial | Role queues only; no assignment rules. Rest: S9. |
| LND-WF-003 | WF | SLA timers with escalation and breach alerts | Partial | Informational timer on the case; no breach alerts or escalation. Rest: S7 with NTF-002. |
| LND-WF-004 | WF | Approval matrix, delegated authority | Partial | Per-approver amount limit from seeded config (Rina PHP 1,000,000); no risk grade or exception dimensions. Rest: S9. |
| LND-WF-006 | WF | Unified case view | Partial | Applicant, rules, score, reasons, trigger, bureau summary, and (S5a) a Documents panel with the checklist, versions and review. (S5b) the income check on the proof of income and the raised trigger in the decision area. Rest: S5 (assisted intake). |
| LND-WF-009 | WF | Counter-offer accepted or rejected in-app | Partial | Staff-marked simulated acceptance (A9). Rest: S7. |
| LND-DEC-006 | DEC | Configurable referral triggers | Partial | Thin file, no bureau hit, amount above limit, grey zone, related party (S10a, code-owned, not configurable). Income mismatch (S5b): raised after the decision by a proof of income check (10% tolerance, a code constant, not configurable); an Auto-approved case becomes Referred. |
| LND-AIS-011 | AIS | Override capture feeding monitoring | Partial | Reason code and rationale stored; no monitoring feed. Rest: S9. |
| LND-PLT-003 | PLT | Tenant branding and localisation | Partial | One tenant from versioned configuration: name, logo, theme colours, locale, currency, date format, time zone; served by `GET /tenant-config`, applied by the UI with a safe fallback. No translated UI text, no settings editor (no admin console in the MVP), no per-tenant fonts. Rest: S9 (editor) and S11 (multi-tenancy). Criteria: `docs/acceptance/plt-theming.md`. |

## S3 Hardening (MVP, 7)

| ID | Module | Requirement | Status | Note |
|---|---|---|---|---|
| LND-BKG-005 | BKG | Booking failure handling, exception queue, reconciliation | In (Partial) | Booking failed status and queue (S3); reconciliation report (S6c): read-only consistency check of our own records for loan ops and the supervisor on the Booking failed screen, simulated. Cut: comparison against the core (no list or read method on the port), repair actions, scheduled runs, exports (docs/deferrals.md). |
| LND-IH-003 | IH | Timeouts, retries, circuit breakers, fallback to referral | Partial | Timeout, bounded retry, bureau outage routes to referral; no circuit breaker. |
| LND-IH-009 | IH | Conformance suite per service category | Partial | One suite each for bureau, KYC/AML, core, run against the simulators. |
| LND-NFR-002 | NFR | API under 500 ms p95 | Partial | Local timing assertion only; no load test. Rest: S11. |
| LND-NFR-003 | NFR | Automated decision under 60 s p95 | Partial | Local timing assertion only. Rest: S11. |
| LND-NFR-005 | NFR | No loss of applications; outage degrades to referral | Partial | Application persisted before checks; outage test. No component-failure recovery. Rest: S11. |
| LND-CMP-005 | CMP | AML screening and escalation | Partial | F6 simulated sanctions hit declines and flags case read-only for Compliance; no pre-disbursement re-screen, no AML export. Rest: S10. |

## S4 Deliverables (MVP, 0 PRD requirements)

Design notes (4 to 6 pages), AI evidence, e2e F1 and F2 if time allows. Mechanics deliverables, not PRD items. Deployment to the dev environment and the video are held until the target is known (see Challenge coverage).

## Next (post-MVP, 19)

### S5 Assisted and file intake (F3, F4; post-MVP, 7)

| ID | Module | Requirement | Status | Note |
|---|---|---|---|---|
| LND-PC-004 | PC | Document checklists per product with conditions | Partial | S5a: seeded checklist with amount and employment-years conditions, pinned to each case by creation time. No checklist configuration (needs the admin console and maker-checker). |
| LND-INT-004 | INT | Loan calculator and indicative offer via core | Deferred | Planned; F3 step 1. |
| LND-INT-010 | INT | Email and file intake with OCR, draft applications | Deferred | Planned; F4. |
| LND-DOC-001 | DOC | Upload with type, size, format validation, virus scan | Partial | S5a: staff upload in the backoffice with a simulated virus scan. No upload from borrower apps (needs a borrower app and login). |
| LND-DOC-002 | DOC | OCR with mismatch flags | Partial | S5b: a SIMULATED OCR port reads the stated income of a proof of income; a figure more than 10% from the declared income is a mismatch (income check per version, append-only, history entries). Cut: extraction from IDs and bank statements. |
| LND-DOC-003 | DOC | Document checklist tracking | In | S5a: Missing, Received, Verified, Rejected with a reason, per version, with case-history entries and a Documents panel on the case. |
| LND-DOC-006 | DOC | Versioned immutable storage, retention | In | S5a: append-only versions and bytes in Postgres behind a storage port, a retention rule per type recorded as `retain_until`, download of any version. A purge job and editable retention rules stay with S10. |

### S6 Secured home loan (F5; post-MVP, 12)

| ID | Module | Requirement | Status | Note |
|---|---|---|---|---|
| LND-PC-009 | PC | Secured-loan attributes | Deferred | Planned. |
| LND-WF-008 | WF | Auto-generated credit memo | Deferred | Planned; committee pack. |
| LND-WF-010 | WF | Credit committee workflow | Deferred | Planned. |
| LND-DOC-004 | DOC | Template document generation | Deferred | Planned. |
| LND-DOC-005 | DOC | E-signature with audit certificate | Deferred | Planned; simulated provider first. |
| LND-COL-001 | COL | Register collateral by type | Deferred | Planned. |
| LND-COL-002 | COL | Appraisal request and valuation capture | Deferred | Planned; simulated appraiser. |
| LND-COL-003 | COL | LTV calculation and enforcement | Deferred | Planned; F5 80.4% vs 80%. |
| LND-COL-004 | COL | Liens, insurance, expiry alerts | Deferred | Planned. |
| LND-COL-005 | COL | Re-appraisal schedules, release on closure | Deferred | Planned. |
| LND-COL-006 | COL | Deposit holds placed and released in core | Deferred | Planned. |
| LND-CMP-002 | CMP | Disclosure statement acknowledged before signing | Deferred | Planned; figures from core. |

## Then (post-MVP, 27)

### S7 Borrower channels (F2 complete, self-service; post-MVP, 18)

| ID | Module | Requirement | Status | Note |
|---|---|---|---|---|
| LND-PC-008 | PC | Eligibility pre-check API | Deferred | Planned. |
| LND-INT-001 | INT | Embeddable application journey (SDK, APIs) | Deferred | Planned; apps/web. |
| LND-INT-003 | INT | Save and resume for 30 days | Deferred | Planned. |
| LND-INT-011 | INT | Lead capture, pre-approved offer acceptance | Deferred | Planned. |
| LND-WF-007 | WF | Request additional information in borrower app | Deferred | Planned; F2 step 3. |
| LND-WF-012 | WF | Withdrawal, expiry, cancellation | In | S2b: staff withdraw and cancel with a reason; seeded offer validity (rule set, 7 days); expired offers cannot be accepted or booked (A52 to A58). |
| LND-DOC-007 | DOC | Bank statement analysis | Deferred | Planned; F2 step 4. |
| LND-SS-001 | SS | Status tracker | Deferred | Planned. |
| LND-SS-002 | SS | Offer review and acceptance | Deferred | Planned; replaces simulated acceptance A9. |
| LND-SS-003 | SS | Loan dashboard read live from core | Deferred | Planned. |
| LND-SS-004 | SS | Repayment and auto-debit | Deferred | Planned. |
| LND-SS-005 | SS | Statements and certificates | Deferred | Planned. |
| LND-SS-006 | SS | Prepayment and payoff quotes | Deferred | Planned. |
| LND-SS-008 | SS | Top-up and repeat-loan offers | Deferred | Planned. |
| LND-NTF-001 | NTF | Borrower notifications, templates per language | Deferred | Planned. |
| LND-NTF-002 | NTF | Staff notifications | Deferred | Planned; SLA breach alerts. |
| LND-NTF-003 | NTF | Delivery log per case | Deferred | Planned. |
| LND-NFR-013 | NFR | WCAG 2.1 AA, application under 10 minutes | Deferred | Planned; borrower journeys. |

### S8 Collections (F7; post-MVP, 9)

| ID | Module | Requirement | Status | Note |
|---|---|---|---|---|
| LND-SS-007 | SS | Restructuring or payment holiday request | Deferred | Planned; F7 step 3. |
| LND-CLX-001 | CLX | Daily delinquency feed and buckets | In | S8a: simulated feed port, buckets from a seeded versioned configuration, daily trigger, case history. S8b: loans booked through F1 and F2 are read by the feed once the demo operator marks an installment missed (simulated), age into a bucket and open a case that links to its application. Criteria: `docs/acceptance/s8b-booked-loans-collections.md`. |
| LND-CLX-002 | CLX | Collection strategies | Deferred | Planned. |
| LND-CLX-003 | CLX | Pre-due and overdue reminders | Deferred | Planned; uses S7 notifications. |
| LND-CLX-004 | CLX | Collector queues, contact log, promise to pay | In | S8a: Collections role (Jun Ramos), queue, append-only contact log, promise tracking, screens. |
| LND-CLX-005 | CLX | Restructuring and settlement, booked in core | Deferred | Planned. |
| LND-CLX-007 | CLX | Contact rules: hours and frequency | In | S8a: hours and frequency enforced on the server (A-S8a-2). Scripts and complaints stay with LND-CMP-009. |
| LND-CLX-008 | CLX | Write-off recommendation and recovery | Deferred | Planned. |
| LND-CMP-009 | CMP | Fair collection practices, complaint logging | Deferred | Planned. |

## Later (post-MVP, 42)

### S9 Configuration and models (F8; post-MVP, 22)

| ID | Module | Requirement | Status | Note |
|---|---|---|---|---|
| LND-PC-003 | PC | Form fields per product and channel | Deferred | Planned. |
| LND-PC-005 | PC | Versioning: draft, review, publish, rollback | Deferred | Deferred as a whole requirement (docs/deferrals.md): products, workflows and templates have no editor in the MVP, so there is nothing to version. The same pattern is built for rule sets under LND-DEC-003. |
| LND-PC-007 | PC | Config export and import between environments | Deferred | Planned. |
| LND-DEC-003 | DEC | Rule sets versioned, published under maker-checker | In | S9a: versioned, published under maker-checker with effective dates, rollback, change log; in-flight applications keep their version. Criteria: `docs/acceptance/s9a-ruleset-publish.md`. |
| LND-DEC-004 | DEC | Test harness against historical applications | In | S9b: a rule-set version is re-decided from the stored inputs of every decided application and compared with the stored decision and with the live version; shown to the checker on the review screen; every run is in the change log. "Sample or historical" is met by the historical applications. Criteria: `docs/acceptance/s9b-decision-test-harness.md`. |
| LND-DEC-008 | DEC | External decision engine option | Deferred | Planned. |
| LND-AIS-005 | AIS | Tenant-specific models | Deferred | Planned. |
| LND-AIS-007 | AIS | Shadow mode | Deferred | Planned. |
| LND-AIS-008 | AIS | Model registry | Deferred | Planned. |
| LND-AIS-009 | AIS | Production monitoring and drift alerts | Deferred | Planned. |
| LND-AIS-010 | AIS | Fairness testing | Deferred | Planned. |
| LND-AIS-012 | AIS | Prohibited features list | Deferred | Planned. |
| LND-RPT-003 | RPT | Decision mix and reason codes | Partial | S10a: outcomes, reason codes and overrides for the supervisor; no rollout or kill-switch dashboard, no charts. |
| LND-PLT-005 | PLT | Holiday calendars, business-day rules | Partial | S9c: seeded, versioned Philippine calendar (SIMULATED) and business-time SLA and turnaround; the editor under maker-checker is deferred. |
| LND-PLT-006 | PLT | Feature flags per module | Deferred | Planned. |
| LND-IH-002 | IH | Per-tenant provider selection, vault credentials | Deferred | Planned. |
| LND-IH-005 | IH | Result caching with validity | Deferred | Planned. |
| LND-IH-006 | IH | Per-call cost tracking | Deferred | Planned. |
| LND-NFR-014 | NFR | Multi-language, multi-currency, formats | Deferred | Planned. |
| LND-CMP-007 | CMP | Fair lending: prohibited features, fairness testing | Deferred | Planned; MVP has reason codes only (DEC-007). |
| LND-CMP-008 | CMP | Model risk governance | Deferred | Planned; recorded in registry. |

### S10 Reports and compliance (post-MVP, 10)

| ID | Module | Requirement | Status | Note |
|---|---|---|---|---|
| LND-RPT-001 | RPT | Origination funnel | Partial | S10a: by product, from the case history; no channel split (one channel), started equals submitted. |
| LND-RPT-002 | RPT | Turnaround and SLA compliance | Partial | S10a: by stage and user, SLA for the referral stage only (24 h); no team split, no other SLA targets. |
| LND-RPT-004 | RPT | Portfolio quality | Deferred | Dropped whole from S10c: vintage curves, roll rates and the NPL ratio need an origination month per loan, a bucket snapshot per feed load and the whole portfolio balance, none of which exists; needs S8b and snapshots. |
| LND-RPT-005 | RPT | Collections performance | Partial | S10c: contact, promise-kept and cure rates and recovery by bucket for the supervisor, over the S8a cases, simulated; recovery means the loan left the feed (no payments feed), no per-collector or per-channel split, no charts. |
| LND-RPT-006 | RPT | Scheduled exports and data feed | Deferred | Planned. |
| LND-RPT-007 | RPT | Regulatory extracts per jurisdiction | Deferred | Planned. |
| LND-CMP-001 | CMP | Consent management, versioned, revocable | In | S10b: four types plus terms, versioned simulated texts, staff view, grant, revoke and re-grant with who, when and why, history entries, six blocked actions, case screen and a Compliance consent records list. Consent text editor, data subject requests (LND-CMP-004) and borrower view stay deferred. |
| LND-CMP-003 | CMP | Bureau data submission files | Deferred | Planned; generated and validated, not submitted. |
| LND-CMP-004 | CMP | Data privacy, access requests, retention | Deferred | Planned. |
| LND-CMP-006 | CMP | Related-party and insider controls | Partial | S10a: flag from the simulated KYC/AML, mandatory referral through the S2 flow, counted in the decision mix. No register, no special approval workflow. |

### S11 Phase 2 and production readiness (post-MVP, 10)

| ID | Module | Requirement | Status | Note |
|---|---|---|---|---|
| LND-BKG-006 | BKG | Tranche or staged disbursement | Deferred | P2. |
| LND-CLX-006 | CLX | External collection agency assignment | Deferred | P2. |
| LND-PLT-002 | PLT | Multi-tenant isolation | Deferred | P2; PRD phase 1 non-goal. |
| LND-DEC-009 | DEC | Champion/challenger | Deferred | P2. |
| LND-AIS-006 | AIS | Pooled cross-tenant models | Deferred | P2; default is no pooling. |
| LND-NFR-001 | NFR | 99.9% availability | Deferred | Needs production hosting. |
| LND-NFR-004 | NFR | 10,000 applications per day, 500 staff users | Deferred | Needs load test and hosting. |
| LND-NFR-006 | NFR | RPO 15 min, RTO 4 h | Deferred | Needs production hosting. |
| LND-NFR-010 | NFR | Penetration testing, ASVS alignment | Deferred | Out of challenge scope. |
| LND-NFR-015 | NFR | Cloud-native, containerised deployment | Deferred | MVP has no containers; deployment target unknown. |
| LND-CMP-012 | CMP | Data residency | Deferred | Depends on hosting region. |

## Challenge coverage

Source: Program Mechanics. Keys CH-n.m (required capability) and ES-n (engineering standard) follow the acceptance files.

| Required item | Phase | Requirement IDs |
|---|---|---|
| CH-1 Role-based access, segregation of duties (1.1 seeded roles, 1.2 backend permissions, 1.3 maker-checker) | S1, S2 | PLT-001, NFR-009, CMP-011, WF-005 |
| CH-2 Application and persistence (capture, validation, persistence) | S1 | INT-005, INT-006, INT-007, PC-002, PC-006, NFR-007 |
| CH-3 Automated credit decision (rules, score and bands, reason codes, decision record) | S1 | DEC-002, DEC-005, DEC-007, AIS-001 to 004, NFR-011, CMP-010 |
| CH-4 Referral review and approval (case review, authority limit, override reason) | S2 | WF-002, WF-004, WF-006, WF-009, DEC-006, AIS-011 |
| CH-5 Booking and disbursement integrity (booking, exact money, duplicates, agreement and history) | S1, S3 | BKG-001 to 004, WF-011, BKG-005 |
| CH-6 Failure handling and tests (failure case, automated tests) | S3, tests in every slice | IH-003, NFR-005, IH-007, IH-009, CMP-005 |
| ES-1 Backend enforcement | S1, S2 | NFR-009, WF-004, WF-005, PC-002 |
| ES-2 Precise money, documented rounding | S1 | BKG-002 (A5, A16, ADR-001) |
| ES-3 Reproducible decisions | S1 | NFR-011, PC-006, AIS-003 |
| ES-4 Data consistency | S1, S3 | BKG-002, BKG-003, WF-011, BKG-005 |
| ES-5 Duplicate prevention, concurrency limits documented | S1, S3 | BKG-004 (A11) |
| ES-6 Clear outcomes, confirmation, useful errors | S1, S2 | DEC-007, WF-006, AC-F1-29, AC-F1-30 |
| ES-7 Tests for success, invalid, unauthorized | S1 to S3 | every slice Definition of Done |
| ES-8 Transparency about simulated and incomplete | S1, S4 | IH-008, IH-007, design notes |
| ES-9 Isolated simulated services with failure triggers | S1, S3 | IH-001, IH-007, IH-009 |

Not covered by any phase (flag):
1. Deployment to the dev environment (Mechanics MVP minimum 1.2, scored under Submission quality) and the video walkthrough: held until the target is known; they have no PRD ID and no phase owns them. Add them to S4 once the target is known.
2. NFR-015 containers are Deferred (S11) while S0 forbids containers; if the dev environment requires a container, S0 or S4 must change.
3. Mechanics asks for a "responsive application"; no PRD ID covers it. Closed: covered by AC-F1-32, AC-F2-23 and AC-S3-33.
4. Design notes and AI evidence are covered by S4 but are not PRD items.
