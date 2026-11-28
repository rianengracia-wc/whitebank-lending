# Architecture

Status: S0 skeleton built (API health, config, request logging, database connection, migrations, backoffice shell, CI); everything else is planned. Update with reality at the end of each slice.
SIMULATED = built in this repo to stand in for an external service (LND-IH-007). Layout per AGENTS.md; MVP builds `apps/api` and `apps/backoffice` only.

## 1. Components and ports
```mermaid
flowchart LR
  UI[apps/backoffice\nNext.js staff UI] -->|REST, JWT| API[apps/api\nNestJS]
  API --> BASE[packages/base\nfeature modules]
  BASE --> DB[(PostgreSQL\nlending tables)]
  BASE --> DEC[Decision engine\nknockouts, scorecard, bands]
  BASE -->|BureauPort| BUR[SIMULATED bureau\npersonas, outage switch]
  BASE -->|KycAmlPort| KYC[SIMULATED KYC/AML]
  BASE -->|CorePort| CORE[SIMULATED core\naccount, schedule, disbursement\nown tables]
  CON[packages/contracts\nport interfaces] -.defines.- BUR
  CON -.defines.- KYC
  CON -.defines.- CORE
  COREPKG[packages/core\nguards, DTOs, decorators] -.used by.- API
```
Ports live in `packages/contracts`; adapters are swappable by configuration. Each simulator has failure switches (outage, timeout, failure after commit).

## 2. Application lifecycle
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
  PendingBooking --> BookingFailed: core error
  BookingFailed --> PendingBooking: safe retry, same key
  Booked --> [*]
  Declined --> [*]
```
Each transition appends a case history row. The decision record is created at the Submitted transition and never changes; human decisions are separate rows referencing it.

## 3. Data model
```mermaid
erDiagram
  APPLICANT ||--o{ APPLICATION : has
  PRODUCT ||--o{ APPLICATION : for
  RULESET_VERSION ||--o{ APPLICATION : pinned
  APPLICATION ||--|| DECISION_RECORD : "automated"
  APPLICATION ||--o{ REVIEW : "recommendation, approval"
  APPLICATION ||--o| BOOKING_REQUEST : prepares
  BOOKING_REQUEST ||--o| LOAN_ACCOUNT : creates
  LOAN_ACCOUNT ||--|{ SCHEDULE_ROW : has
  LOAN_ACCOUNT ||--|| DISBURSEMENT : has
  APPLICATION ||--o{ CASE_HISTORY : logs
  USER }o--|| ROLE : has
```
Every table carries tenant_id (A14). Money is NUMERIC(18,2). LOAN_ACCOUNT, SCHEDULE_ROW, DISBURSEMENT belong to the SIMULATED core (own tables); lending stores only the account reference. DECISION_RECORD holds inputs snapshot, ruleset version, scorecard version, rule results, score, band, reason codes, outcome, mode=simulated.

## 4. Security boundaries
```mermaid
flowchart TB
  subgraph Browser
    UIc[Backoffice UI\nhides actions, UX only]
  end
  subgraph API trust boundary
    AUTH[JWT guard: 401] --> RBAC[Role guard: 403]
    RBAC --> VAL[DTO validation: 422]
    VAL --> SVC[Service rules\nauthority limit, state check,\nmaker != checker, override reason]
    SVC --> TX[(DB transaction\nunique idempotency key)]
  end
  UIc --> AUTH
```
| Control | Enforced at |
|---|---|
| Authentication | JWT guard (API) |
| Role permissions | Role guard per route (API); UI hiding is cosmetic |
| Authority limit | Approval service, limit from pinned ruleset config |
| Maker-checker | Service compares preparer and approver ids, inside the transaction |
| Override reason | DTO plus service rule |
| Input limits | DTO validation and service check against product |
| Idempotency | Unique key in DB inside transaction |

## Money and idempotency
- decimal.js in code, NUMERIC(18,2) in the database, decimal strings in JSON; no floats (ADR-001 R1).
- Schedule: reducing balance, monthly rate annual/12, level payment rounded half-up to centavo, last instalment absorbs residual so the total equals principal plus interest (A5). Computed only inside the SIMULATED core adapter (see PLAN flag on ADR-001 R2).
- Booking: client sends an idempotency key; the table has a unique constraint on (tenant, key) and on application id. In one transaction: lock the application row, check status, create account, schedule, disbursement, history. A replay with the same key and same fingerprint returns the stored result; a different key for a booked application is refused. A core failure after commit is recovered by retrying with the same key; the core adapter is itself idempotent on key.

## Simulated vs real
| Item | Status |
|---|---|
| Credit bureau, KYC, AML, fraud | SIMULATED, deterministic personas, no real list screening |
| Core banking (account, schedule, disbursement) | SIMULATED, separate adapter and tables |
| E-signature, borrower acceptance | SIMULATED staff action |
| Scorecard | Real code, cold-start table, not a trained model |
| Auth | Demo credentials, no SSO or MFA |
| Decision, roles, maker-checker, history, idempotency | Real, implemented in this repo |
Simulated output is labelled in the UI, the decision record and history.

## Built in S0 (skeleton)
- `apps/api`: NestJS app with `GET /health` (open, status fields only, ADR-003 R1), configuration read from the environment and validated at start (fails naming the missing setting), one structured JSON log line per request with a request id and no personal data, migration scripts.
- `packages/base`: the TypeORM data source, connected in the background with a retry, and the empty `migrations/` folder. The API starts when the database is down and reports it.
- `packages/core`: config loader and the request id and logging middleware. `packages/contracts`: empty placeholder; ports arrive in S1.
- `apps/backoffice` and `packages/ui`: an empty application shell (`AppShell`) with a navigation placeholder, usable at phone and desktop widths.
- CI: GitHub Actions on pull requests runs lint, test and build for the packages a change touches (`scripts/ci-scope.mjs`), with a Postgres service. Tests that need a database read `DATABASE_URL` and fail in CI if it is missing.
## Known technical limitations
- Idempotency and locking assume a single Postgres instance; no distributed locks, no outbox or reconciliation job.
- Config is seeded and versioned in the database but there is no editor or maker-checker for config.
- History immutability is by API design and a DB rule, not tamper-evident.
- No rate limiting beyond a basic throttler; no MFA; no field-level encryption.
- Bureau retries and circuit breaker are minimal (single timeout then refer).
- No deployment yet (held).
- S0: errors are not yet RFC 9457 problem+json and there is no default-deny auth guard; both arrive with the first real route in S1.
- S0: the shell navigation is a single static placeholder; data-driven navigation and the active state arrive with the first screens.