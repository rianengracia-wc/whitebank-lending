# WhiteBank Lending MVP: product and technical design notes

## 1. Problem and scope
**Problem.** A bank's personal loans pass through manual steps that are slow and hard to audit: who may approve what, whether a loan was booked twice, why a decision was made. WhiteBank Lending is a white-label loan origination and decisioning product (Philippines first). The MVP takes one application from intake to a booked loan with enforced roles, reproducible decisions and safe retries.

**Users (all staff, seeded demo accounts).** Loan officer (creates applications, reviews referrals, recommends), approver (approves within an authority limit), loan ops (prepares booking, retries failures), loan ops supervisor (booking checker), compliance (read-only sanctions queue), demo operator (flips simulator failure switches).

**Chosen scope.** Two staff-facing apps: `apps/api` and `apps/backoffice`. Four journeys: F1 Maria (auto-approved, booked), F2 Joel (referred, recommended, approved within limit, counter-offer, booked), F6 Ramon (sanctions decline) and the failure cases (bureau outage routes to referral; a failed booking is retried safely). Tenant branding and localisation is included. Extra staff-side slices were built on the same flows: withdrawal and offer expiry, case documents with a simulated virus scan and OCR income check, versioned consent, rule-set publishing under maker-checker with a test harness, supervisor reports, collections (fed by booked loans), failure-switch buttons on the Demo page, list pagination, API rate limiting and a redesigned sign-in screen. Plan: [PLAN.md](../PLAN.md); phase list: [ROADMAP.md](../ROADMAP.md).

**Success criteria.** For the four core journeys, 98 acceptance criteria in [docs/acceptance](../acceptance/f2-referral.md), 57 of them Must (named by the Mechanics document); the extra slices add 309 more in the same folder, each tested by id for the success, invalid-input or unauthorized case it names. Among them: a decision replays to the same outcome; booking twice is impossible, also under concurrent requests; a bureau outage never declines or auto-approves.

**Key assumptions** (full list in [assumptions.md](../assumptions.md)):

| ID | Assumption |
|---|---|
| A1 | One seeded personal loan: PHP 20,000 to 500,000, 6 to 60 months, 12.00% a year |
| A3, A29 | Fixed cold-start scorecard (a points table, not an AI model): 700 and above approves, 600 to 699 refers, below 600 declines; maximum auto-approval PHP 150,000 |
| A5 | Reducing-balance interest, monthly rate annual/12, level payment rounded half-up to the centavo, last payment absorbs the residual |
| A7, A8 | Seeded users; approver Rina Aquino's limit is PHP 1,000,000; booking is prepared by loan ops and approved by the supervisor, an override is recommended by the officer and approved by the approver |
| A9, A12 | Borrower acceptance and e-signature are a labelled, simulated staff action; an over-limit approval sets status Escalated, with no higher approver workflow |

**Explicit deferrals against the PRD.** Of 139 PRD requirements, phases S0 to S3 cover 51; the other 88 sit in phases S5 to S11, documented and not built: assisted and file intake, secured home loans, borrower channels, collections, rule editor and model governance, reports and privacy, multi-tenancy and production hardening ([ROADMAP.md](../ROADMAP.md)). The staff console is deployed on Vercel and the API with PostgreSQL on Render ([deployment.md](../deployment.md)); the extra slices above were built from the later phases, so the phase counts understate what exists.

## 2. One referred-loan journey (F2, Joel Reyes, PHP 200,000)
1. **Intake and review.** The loan officer enters Joel's application. The simulated bureau returns a thin file and a score of 612; the thin-file trigger sends the case to Referred, not Declined. The officer sees rule results, score, reason codes, the trigger and the bureau summary.
2. **Recommendation.** The officer recommends a counter-offer of PHP 120,000 over 36 months. It departs from the automated outcome, so a reason code and a rationale are required.
3. **Approval.** The approver (limit PHP 1,000,000) approves; an over-limit approval is blocked and escalated. She cannot approve without a recommendation or one she made herself.
4. **Offer and booking.** The counter-offer becomes the offer and is marked accepted (simulated). Loan ops prepares the booking, the supervisor approves it, and the simulated core creates the account, exact schedule and disbursement on the approved terms.
5. **Record.** The case history shows every step, role and time, including the override reason.

Must acceptance criteria ([f2-referral.md](../acceptance/f2-referral.md)):

| ID | Testable criterion |
|---|---|
| AC-F2-01, 03 | Thin file refers (score 612, grade C) with reason codes and the named trigger |
| AC-F2-06 | Case view shows rule results, score, reason codes, trigger and bureau summary |
| AC-F2-07, 11 | Another role's case returns 403; only a loan officer recommends (case becomes Recommended, AC-F2-08) |
| AC-F2-09 | PHP 120,000 over 36 months is accepted; out-of-limit amounts or tenors are rejected |
| AC-F2-10 | An override without a reason code and rationale is rejected |
| AC-F2-12 to 14 | Approval within limit succeeds; at limit plus 0.01 it is blocked and escalated; the limit is read from configuration and tested at the exact boundary |
| AC-F2-15, 16 | No approval without a recommendation or of one's own; loan officer and loan ops cannot approve |
| AC-F2-18, 19 | Offer cannot be accepted before approval; the booked account matches the counter-offer, not the request |
| AC-F2-20 | Maker-checker, exact schedule and idempotency pass for the F2 case |

## 3. System view
```mermaid
flowchart LR
  UI[apps/backoffice\nNext.js staff UI] -->|REST, JWT via server proxy| API[apps/api\nNestJS]
  API --> BASE[packages/base\nfeature modules]
  BASE --> DB[(PostgreSQL\nlending tables)]
  BASE --> DEC[Decision engine\nknockouts, scorecard, bands]
  BASE -->|BureauPort, packages/contracts| BUR[SIMULATED bureau\npersonas, outage switch]
  BASE -->|KycAmlPort| KYC[SIMULATED KYC/AML]
  BASE -->|CorePort| CORE[SIMULATED core\naccount, schedule, disbursement\nown tables]
```
The browser reaches the API only through a Next route handler that keeps the session token out of page scripts and forwards an allow-listed set of routes. Feature modules in `packages/base` reach the bureau, KYC/AML and core only through ports in `packages/contracts`, each with a simulated adapter (deterministic personas, failure switches for outage, timeout, malformed reply and failure after commit). One integration service applies the timeout, bounded retries and a reply check to every call. The decision engine is a pure function of the inputs and a versioned rule set. Simulated output is labelled in the UI, the decision record and the case history; the core has its own tables, so case, decision and core records can be checked for agreement. Detail: [architecture.md](../architecture.md).

## 4. Application lifecycle and data model
```mermaid
stateDiagram-v2
  [*] --> Submitted
  Submitted --> AutoApproved: band approve
  Submitted --> Referred: band refer / trigger / bureau outage
  Submitted --> Declined: knockout or band decline
  Referred --> Recommended: loan officer + reason if override
  Recommended --> Approved: approver within limit
  Recommended --> Declined: approver declines
  Recommended --> Escalated: above authority limit
  AutoApproved --> OfferAccepted: simulated acceptance
  Approved --> OfferAccepted: simulated acceptance
  OfferAccepted --> PendingBooking: loan ops prepares
  PendingBooking --> Booked: supervisor approves (different user)
  PendingBooking --> BookingFailed: core did not confirm
  BookingFailed --> Booked: retry, same stored key
  Booked --> [*]
  Declined --> [*]
  Escalated --> [*]
```
Each transition appends a case history row. The **decision record** is created at submission and never changes: inputs snapshot, rule-set and scorecard versions, rule results, score, band, reason codes, outcome and the simulated label. Human steps (recommendation, approval) are separate rows that reference it. The **loan account**, schedule and disbursement are created by the simulated core inside the booking transaction; lending tables keep only the account reference. The rule-set version in force is pinned to the application at creation, so a later version never changes an application in flight. Tables carry a tenant id (schedule rows reach it through their loan account); money is NUMERIC(18,2), decimal.js in code and decimal strings in JSON, never floats.

## 5. Security boundaries
| Control | Enforced at | Test from the wrong caller |
|---|---|---|
| Authentication | JWT guard on every route; only health and sign-in are open | 401 |
| Role permissions | Role guard per route in the API; hiding a button in the UI is cosmetic | 403 per role |
| Authority limit | Approval service, limit read from the rule set pinned to the application, inside the transaction | boundary at limit and limit plus 0.01 |
| Maker-checker | Service compares preparer and approver ids inside the transaction | same user refused |
| Override reason | DTO and service rule | rejected without reason |
| Input limits | DTO validation, then a check against product limits | 422 |
| Idempotency | Unique key in the database inside the transaction | replay and concurrent request |
| Sanctions detail | Redacted by role in the API; other roles see a generic decline | loan officer view |

Every route is default-deny: it needs an explicit public or role marker. Rules sit in the service layer, not only in controllers or the UI, so any caller of the service is held to them ([ADR-003](../adr/003-backend-enforced-permissions.md)). Failure-switch endpoints exist only for the demo operator and only in demo mode.

## 6. Three technical decisions
### Decision 1: simulated services behind ports ([ADR-002](../adr/002-simulated-services-behind-ports.md))
**Alternatives.** Stub objects in tests only; a mock HTTP server per provider. **Rationale.** The demo and video need failure cases in the running app, and a real provider must replace a simulator without touching workflow or decision logic. **Trade-offs.** An interface per service and a conformance suite per port. **Risks.** A real provider's API shape may force a port change; simulators prove our code's behavior, not the provider's. **Reconsider if** a provider's real API forces a port change or the dev environment offers sandbox providers.

### Decision 2: idempotent booking ([ADR-004](../adr/004-idempotent-booking.md))
**Alternatives.** A key derived from the request (two legitimate bookings with equal data would collide, and the client could not control retries); an application-level lock only (does not survive concurrent requests). **Rationale.** A client-supplied key with database uniqueness on tenant and key, and on the application id; one transaction that locks the application row and creates account, schedule, disbursement and history; replay with the same key returns the stored result; a different key for a booked application is refused; the simulated core is itself idempotent on the key, so "core committed, reply lost" is recoverable. **Trade-offs.** Clients must generate and keep keys. **Risks.** Safe only on one Postgres instance; no distributed lock or outbox; the simulated core is called inside the transaction. **Reconsider if** the service runs on more than one database instance or the real core has its own idempotency semantics.

### Decision 3: immutable, reproducible decision records ([ADR-005](../adr/005-immutable-reproducible-decisions.md))
**Alternatives.** Updating one decision row as the case progresses (loses what the system decided at the time); event sourcing for all state (more machinery than the MVP needs). **Rationale.** Append-only decision records and case history, enforced by API design and a database trigger that rejects update and delete; rules and scorecard versioned and pinned to the application; a replay test reruns stored inputs against stored versions and must reproduce outcome and score. **Trade-offs.** A changed outcome needs a new row, and the UI reads the latest human decision next to the original record. **Risks.** Immutability is not tamper-evident: a database administrator can still change data. **Reconsider if** tamper-evidence (a hash chain) is required or rule editing is built.

## 7. Limitations and next steps
**Not built because no provider or channel exists in the brief.** Every external service is simulated, and the scorecard is a fixed points table, not a trained model. Notifications (email or SMS) need a delivery provider; the references name none, so nothing is sent. A borrower app, borrower login and e-signature are outside this release, so offer acceptance is a labelled staff action. Sign-in uses demo credentials, with no SSO or MFA. Nothing was proven against a real provider.

**Not done.** The video walkthrough and a browser end-to-end suite are not done; the develop environment runs on free plans (the API sleeps when idle and the database expires after 30 days); the screens are tested with mocked API calls plus manual walkthroughs, which once missed a proxy route the screens needed.

**Engineering limits we accepted** ([architecture.md](../architecture.md)):
- A timeout does not cancel work already running, so a real core adapter must be idempotent and atomic on its side; a booking approval can hold its transaction for about 6.6 s in the worst case.
- Idempotency and locking assume one Postgres instance; there is no outbox or reconciliation job.
- The duplicate-open-application check is application-level, so two simultaneous submits could both pass.
- An application whose decision step crashes stays Submitted; no sweeper picks it up.
- Simulator switches live in one API process and reset on restart.

**Next most valuable steps.**
1. Record the video; add Playwright end-to-end tests for F1 and F2.
2. A reconciliation job and outbox for bookings, and a partial unique index for open applications.
3. Configuration editor with maker-checker and versioned publishing, so config changes follow the same controls as decisions (S9).
4. Borrower channels to finish F2's information-request steps (S7), then collections (S8).
5. Tamper-evident history and MFA before any production use (S10, S11).

## References
- [PLAN.md](../PLAN.md), [ROADMAP.md](../ROADMAP.md), [STATUS.md](../STATUS.md), [assumptions.md](../assumptions.md), [architecture.md](../architecture.md)
- Acceptance: [F1](../acceptance/f1-auto-approve.md), [F2](../acceptance/f2-referral.md), [S3 hardening](../acceptance/s3-hardening.md), [tenant theming](../acceptance/plt-theming.md)
- Decisions: [ADR-001](../adr/001-money-and-core-boundary.md), [ADR-002](../adr/002-simulated-services-behind-ports.md), [ADR-003](../adr/003-backend-enforced-permissions.md), [ADR-004](../adr/004-idempotent-booking.md), [ADR-005](../adr/005-immutable-reproducible-decisions.md), [ADR-006](../adr/006-failure-handling-and-safe-retry.md)
- [AI-assisted development evidence](ai-evidence.md)
