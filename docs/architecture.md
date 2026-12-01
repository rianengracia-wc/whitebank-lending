# Architecture

Status: S0 to S3 (F1, F2, F6, tenant theming, hardening) and the extra slices S2b, S3b, S5a, S5b, S6c, S8a, S8b, S9a, S9b, S9c, S10a, S10b, S10c, S12a, S13a, S14a and S15a (and the api-rate-limiting change) are built, and the develop environment is deployed (see the Deployment section). Update with reality at the end of each slice.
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
  BASE -->|VirusScanPort| SCAN[SIMULATED virus scan\nEICAR test string]
  BASE -->|DocumentStoragePort| DOCS[Document store\nPostgres adapter]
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
  Declined --> Declined: sanctions hit escalated to Compliance (flag, read-only)
  Referred --> Recommended: loan officer + reason if override
  Recommended --> Approved: approver within limit
  Recommended --> Declined: approver declines
  Recommended --> Escalated: above authority limit
  AutoApproved --> OfferAccepted: simulated acceptance
  Approved --> OfferAccepted: simulated acceptance
  OfferAccepted --> PendingBooking: loan ops prepares
  PendingBooking --> Booked: supervisor approves (different user)
  PendingBooking --> BookingFailed: core did not confirm after bounded attempts
  BookingFailed --> Booked: loan ops retries, same stored key
  AutoApproved --> Expired: offer validity elapsed (system)
  Approved --> Expired: offer validity elapsed (system)
  AutoApproved --> Withdrawn: loan officer, with a reason (also Cancelled)
  Referred --> Withdrawn: same, from Referred, Recommended, Approved, Escalated, Offer accepted, Pending booking approval
  Withdrawn --> [*]
  Cancelled --> [*]
  Expired --> [*]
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
  APPLICATION ||--o| RECOMMENDATION : "officer, an override"
  APPLICATION ||--o| APPROVAL : "approver or escalation"
  DECISION_RECORD ||--o{ RECOMMENDATION : references
  DECISION_RECORD ||--o{ APPROVAL : references
  TENANT ||--o{ TENANT_SETTINGS : "versioned branding"
  APPLICATION ||--o| BOOKING_REQUEST : prepares
  APPLICATION ||--o| COMPLIANCE_ESCALATION : "sanctions decline"
  APPLICATION ||--o{ CONSENT_EVENT : "grant or revoke (append-only)"
  CONSENT_TEXT ||--o{ CONSENT_EVENT : "text per terms version"
  BOOKING_REQUEST ||--o| LOAN_ACCOUNT : creates
  LOAN_ACCOUNT ||--|{ SCHEDULE_ROW : has
  LOAN_ACCOUNT ||--|| DISBURSEMENT : has
  APPLICATION ||--o{ CASE_HISTORY : logs
  USER }o--|| ROLE : has
```
Rule sets (S9a): `ruleset_versions` holds one row per version with a state (draft, in_review, published, archived), its maker and checker; approval records an effective date and archives nothing: the version in force is the Published row with the latest date not after now (a later one is scheduled), intake pins that row, and a unique index allows one version per effective date. A draft changes only the bands and approver limits; the maker submits, a different credit risk manager or tenant administrator publishes (checked in the service, inside the transaction, under a product-row lock), and every step is appended to `ruleset_change_log` (insert-only). Rollback creates a new Draft from an earlier version; no version is edited or deleted, so a decision record's version always loads and replays. Test harness (S9b): `POST /rulesets/{id}/test-run` re-decides every stored decision input with the chosen version and with the live one through the pure `decide`, inside a repeatable-read, read-only transaction (no port is called and no decision, application or history row is written), compares each result with the stored decision and the live version, and appends one `test_run` entry to the change log; results are not stored.

Every table except `sim_schedule_rows` (reached through its account) carries tenant_id (A14). Money is NUMERIC(18,2). LOAN_ACCOUNT, SCHEDULE_ROW, DISBURSEMENT belong to the SIMULATED core (own tables); lending stores only the account reference. DECISION_RECORD holds inputs snapshot, ruleset version, scorecard version, rule results, score, band, reason codes, outcome, mode=simulated.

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
- Booking: client sends an idempotency key; the table has a unique constraint on (tenant, key) and on application id. In one transaction: lock the application row, check status, create account, schedule, disbursement, history. A replay with the same key for the same application returns the stored result; a different key for a booked application is refused. A core failure after commit is recovered by retrying with the same key; the core adapter is itself idempotent on key.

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
- `apps/api`: NestJS app with `GET /health` (open, status fields only, ADR-003 R1), configuration read from the environment and validated at start (fails naming the missing setting; `APP_ENV`, `develop` or `staging`, names the deployment and is required in production mode, and `/health` does not report it), one structured JSON log line per request with a request id and no personal data, migration scripts.
- `packages/base`: the TypeORM data source, connected in the background with a retry, and the empty `migrations/` folder. (Later: the seed runs named seeders once each and records them in the `seeders` table, like `migrations`; the dev environment is described in `docs/deployment.md`.) The API starts when the database is down and reports it.
- `packages/core`: config loader and the request id and logging middleware. `packages/contracts`: empty placeholder; ports arrive in S1.
- `apps/backoffice` and `packages/ui`: an empty application shell (`AppShell`) with a navigation placeholder, usable at phone and desktop widths.
- CI: GitHub Actions on pull requests runs lint, test and build for the packages a change touches (`scripts/ci-scope.mjs`), with a Postgres service. Tests that need a database read `DATABASE_URL` and fail in CI if it is missing.
## Built in S1 (flow F1)
- `packages/base`: modules for auth, applications (intake, duplicate check, consents, rule-set version pinned at creation), decisioning (pure `decide(inputs, ruleSet)`: knockouts, then the cold-start scorecard, bands, reason codes; immutable decision records with replay), booking (offer acceptance, prepare, maker-checker approve in one transaction with a row lock and an idempotency key), history (append-only), consents (S10b: four types plus terms, versioned simulated texts, grant, revoke and re-grant as append-only events with a history entry each, and a guard that blocks six forward actions while credit check or data processing is revoked; the F1 consent rows are never rewritten), and the simulated adapters (bureau, KYC/AML, core with exact schedule and loan account, disbursement) behind the ports in `packages/contracts`. Two migrations; append-only and one-core-record-per-application rules are enforced in the database.
- `packages/core`: default-deny JWT guard and role guard (a route needs `@Public()` or `@Roles()`), problem+json filter, validation pipe, money type, shared DTOs. `apps/api`: wires the modules; 15 routes, asserted exactly by a test.
- `apps/backoffice`: sign-in, applications list, new application, case view (offer, consents, decision, loan and schedule, history), booking queue, confirmation dialogs; the browser reaches the API only through a Next route handler that holds the session cookie and forwards an allow-listed set of routes (a backend-for-frontend, chosen to keep the token out of browser scripts). Inside the app: components render, TanStack Query hooks hold data, one typed resources module owns the API calls and pure functions hold the screen logic. `packages/ui`: shell, button, confirm dialog, brand tokens in the app.
- Tests: 20 core, 52 base, 237 api, 11 ui, 43 backoffice, including an F1 journey test and 154 acceptance tests written independently from the criteria.
## Built in S3 (hardening)
- Failure handling (ADR-006): every bureau, KYC/AML and core call goes through `IntegrationService` (`packages/base/src/integration`): a timeout per call (2 s), up to 3 attempts for an outage or a timeout with pauses of 200 and 400 ms, a reply check against the contract validators in `packages/contracts`, then a typed `PortUnavailableError`. A malformed reply is not retried.
- Intake saves first, decides second: the application, consents and Submitted history entry commit before any external call; the decision step runs outside a transaction while it gathers data, then records the decision in a second transaction. An unavailable bureau or KYC/AML makes the decision a referral with a code-owned reason (RF_BUREAU_UNAVAILABLE, RF_KYC_UNAVAILABLE), no score when the bureau was not consulted, and a record that marks the service not consulted.
- Simulator failure switches (`SimulatorSwitches`, in memory): outage, timeout, malformed and, for the core, failure after commit, with an optional call count. Only the demo operator role can read or change them, through `GET` and `PUT /dev/simulators`, and only when `DEMO_MODE=true`. The Demo page of the staff console (S12a) drives two of them with buttons (core and bureau, outage for 3 calls) and Clear all failures, and shows all six; demo mode off is read from the API's 403 on the switch read, never from a flag in the console. The console proxy forwards `GET dev/simulators` and `PUT dev/simulators/{bureau|kyc_aml|core|delinquency_feed|virus_scan|ocr}` and nothing else under `dev/simulators`, and refuses a cross-site POST or PUT by its Origin header.
- Booking failure: a core failure leaves the application Booking failed with the approval and the idempotency key kept, after the bounded attempts; `GET /queues/booking-failed` lists it for loan ops and the supervisor; `POST /applications/{id}/booking/retry` (loan ops) reuses the stored key and books once, also when the core had already committed (the simulated core writes a failure-after-commit account on its own connection, and its create is idempotent on the key).
- Sanctions decline (F6): KO_SANCTIONS declines before any score and, in the same transaction, writes an append-only `compliance_escalations` row; the case is read-only (`ApplicationDto.readOnly`, `ComplianceService.assertWritable` in every action). Compliance (Diane) reads the queue and the detail; every other role sees the decision as a generic borrower-safe decline and the history without notes (`redactForRole`, applied to the case, decision, replay and history reads).
- Tests: contracts 7, core 68, base 136, api 480 and more, backoffice 18 files or more at the end of wave 3b; one conformance suite per port, local timing assertions (`apps/api/src/acceptance/s3/timing.acceptance.spec.ts`, no load test).
## Built in S10a (reports and related party)
- `packages/base/src/collections` (S8a, F7 steps 1 and 2): `CollectionsService` loads the simulated daily feed through `DELINQUENCY_FEED_PORT` (a feed `source` field leaves room for a second source), upserts `collection_cases` in one transaction under an advisory lock, cures loans that left the feed and resolves promises; `logContact` takes a row lock on the case, checks the contact rules (`contact-rules.ts`, pure) with the server clock (`CollectionsClock`), then writes `collection_contacts`, `collection_promises` and `collection_case_history` together. Buckets, hours, frequency and promise limits come from the seeded, versioned `collections_config` (never edited). Contacts and history are append-only (trigger). The feed is read under the load lock; an empty feed while cases are open counts as a failed feed (503, code `FEED_UNAVAILABLE`), never as "every loan was paid". Five routes under `/collections`, each `@Roles('collections')`; the case DTO carries the contact window of the configuration in force; the feed has a failure switch (`delinquency_feed`). Jun, configuration v1 and the four simulated loans come from the tracked seeder `collections-demo` (appended after the others, so a deployed database gets it). Backoffice: `/collections` and `/collections/[id]`. The role has no case access (`CASE_ROLES` leaves it out).
- `packages/base/src/reports`: `ReportsService` runs four on-request SQL aggregates over `case_history`, `decision_records`, `recommendations` and `compliance_escalations` (no table, no migration); `ReportsController` has three GET routes under `/reports` (funnel, turnaround, decision-mix), each `@Roles('loan_ops_supervisor')`, with an optional `from` and `to` (UTC days, 400 on a bad range). Escalated sanctions declines count as `DECLINED_RESTRICTED`. Limit: no index or read model (`shortcut:` in the service).
- Related party: `KycAmlResult.relatedParty` (optional, simulated) is stored in the decision inputs when true; `decide` adds the code-owned `RF_RELATED_PARTY` after the knockouts (before thin file; after the unavailable codes on an outage referral). A knockout or a score under 600 still declines. No rule-set version change.
- Staff console: `/reports` (supervisor navigation entry), `lib/reports/reports-model.ts` for the pure display logic, three report queries behind the BFF allow-list (GET only).


## Built in S10c (collections performance report)

- `packages/base/src/reports`: `ReportsService.collectionsPerformance` runs one on-request SQL aggregate over `collection_cases`, `collection_contacts` and `collection_promises` for the cases created in the range, and computes rates and sums with decimal.js (`GET /reports/collections-performance`, `@Roles('loan_ops_supervisor')`, GET only, no table, no migration). The date-range validation is shared with the other reports (`parseRange`).
- `packages/base/src/booking`: `BookingReconciliationService` (S6c) serves `GET /queues/booking-reconciliation` for loan ops and the supervisor on the same controller as the Booking failed queue. It reads the booking cases in one `REPEATABLE READ READ ONLY` snapshot (applications, booking requests, decision records, approvals, `sim_loan_accounts`, `sim_schedule_rows`, `sim_disbursements`, the Booking failed history entries), applies seven checks in a pure function with decimal.js and writes nothing; it never asks the core (the port has no read method). The Booking failed screen shows it as a section.
- `packages/core`: `CollectionsPerformanceDto` and `COLLECTIONS_REPORT_MIN_CASES`. No new role or action (`view_reports`).
- Staff console: a fourth section on `/reports`, `lib/reports/reports-model.ts` for the display logic, one more query behind the BFF allow-list.
## Built in S13a (sign-in redesign)

- `apps/backoffice/components/login/login-form.tsx` renders a split screen (a dark brand panel from `lg`, a compact brand bar below it) and one card with a role `Select` and a typed Password; it only renders. `lib/login/demo-users.ts` holds the ten demo users as data, the demo password and the option label; `lib/login/sign-in-message.ts` holds the wording by status (401 and 422 one text, 429 a wait text, anything else "not available") and the missing-role message.
- The picked role is the account that signs in: the option value is the username, sent with the typed password to `POST /api/session`. There is no User name field; one visually hidden, read-only, `aria-hidden` username input lets a password manager pair the account with the password.
- `app/layout.tsx`: the signed-out branch is full width and no longer shows the environment label; the label stays in the signed-in shell (sidebar and phone header), and the fail-fast error page is unchanged.
- No API, contract, proxy allow-list or migration change; the sign-in route and the cookie are as before.

## Built in S9c (holiday calendars and business-day rules)

- `packages/core/src/shared/holidays.ts`: `HolidayCalendarDto` and the pure rules `isBusinessDay`, `businessSeconds`, `addBusinessSeconds`, `nonBusinessDays` (tenant time zone, weekends and listed holidays skipped, one business day is 24 h of business time). One implementation for the API and the console.
- `packages/base/src/holidays`: `HolidaysService` reads the highest active version of the tenant calendar (tables `holiday_calendars` and append-only `holidays`, migration `1764011000000`, seeder `holiday-calendar`, SIMULATED data); `GET /holiday-calendar` is read-only for every signed-in role.
- `packages/base/src/reports`: `turnaround()` reads the stage pairs and measures them in TypeScript with `businessSeconds` (injectable `CLOCK`); the body carries `businessDaysOnly` and `calendarVersion`.
- Staff console: `useHolidayCalendar()` behind the BFF allow-list; `slaInfo` gives the case timer and the queue business elapsed time, the due time and the days not counted, and falls back to clock time without the calendar.

## Built in S2b (withdrawal, cancellation, expiry)
Decision record: [ADR-007](adr/007-closure-and-lazy-offer-expiry.md).
- `packages/core`: statuses Withdrawn, Cancelled, Expired (`TERMINAL_STATUSES`, part of `CLOSED_STATUSES`, so the duplicate check frees them), `WITHDRAWABLE_STATUSES`, action `close_case` (loan officer), `offerValidityDays` and `offerExpiry` in the rule-set config (default 7 days).
- `packages/base/src/closure`: `ClosureService` (withdraw and cancel in one transaction with a row lock and a history entry), `ExpiryService` (one SQL statement moves every unaccepted offer past `offer_expires_at` to Expired and writes one system history entry each; called at the start of case reads, queue reads and the offer and booking actions, no scheduler), and a `CLOCK` provider so tests can set the time. One migration adds `offer_expires_at`, `closed_reason`, `closed_by`, `closed_at` to `applications`.
- Staff console: `case-closure.tsx` (Withdraw and Cancel behind a confirmation that asks for the reason, the closure notice), the offer expiry on the offer card, `lib/case/closure-form.ts` for the reason rule.

## Built in S5a (case documents)
- `packages/base/src/documents`: `DocumentsService` and `DocumentsController` (four routes under `applications/{id}/documents`: read the checklist and versions, upload, download a version, review a version). Case visibility is `ApplicationsService.canSee`; only the loan officer uploads and reviews (A53, A56).
- Ports in `packages/contracts`: `VirusScanPort` (SIMULATED adapter, `simulated: true`, a `virus_scan` switch behind `/dev/simulators`) and `DocumentStoragePort` (`put` and `get`, the Postgres adapter writes inside the caller's transaction; an object-store adapter can replace it). A scan call goes through `IntegrationService` before the transaction; an infected file or an unreachable scan stores nothing.
- Data (migration `1764005000000`): seeded `document_checklists` and `document_retention_rules`; append-only `case_document_requirements`, `document_blobs`, `document_versions` and `document_reviews` (the `forbid_change()` trigger). The checklist is the version in force at the application's creation, pinned on first read or write.
- Rules (`documents/rules`, pure): content-signature sniffing, strict base64, file-name sanitising, `resolveChecklist` (amount compared as decimals, employment years from the stored decision inputs), `rowStatus`, `retainUntil`. After an upload commits, `DocumentStoredHooks` runs registered handlers with ids and the storage key only (the attachment point for S5b, OCR).
- `GET /applications/{id}/documents` writes once: the first read of a case pins its checklist rows (idempotent, unique per case and type). Case history gets one entry per document action with the status unchanged (`document_uploaded`, `document_upload_refused`, `document_upload_failed`, `document_verified`, `document_rejected`); two case-history requirements were modified for it.
- Staff console: a Documents panel on the case page (`components/case/documents-panel.tsx`, `lib/case/documents-model.ts`); the data hook is off until the panel is opened and always off for Compliance and the demo operator. Upload and download travel as base64 JSON through the proxy (A53).
- S5b OCR (`income-verification` module, migration `1764009000000`): an `OcrPort` in `packages/contracts` with a SIMULATED adapter (reads `MONTHLY-INCOME: <amount>`, `simulated: true`, an `ocr` switch) behind the integration service; a handler registered on `DocumentStoredHooks` reads each stored proof of income and writes one append-only `income_checks` row per version (matches, mismatch, not_read, unavailable) with a history entry by `system`. A mismatch moves an Auto-approved case to Referred under a row lock; the trigger RF_INCOME_MISMATCH is derived from the checks and added to the decision DTO (`raisedTriggers`), the case referral and the referral queue, never to the decision record.

## Built in S14a (list pagination)

- `packages/core`: `PageQuery` (`limit` 1 to 100, `offset` 0 or more, bad values 422), `ApplicationsQuery` (`status`), `ChangeLogQuery` (`order`), `sendTotal` and `TOTAL_COUNT_HEADER`, and the shared constants `PAGE_MAX`, `PAGE_DEFAULT`, `PAGE_SIZES` (`shared/paging.ts`, also used by the console).
- `packages/base`: nine list routes take the optional window and always send `X-Total-Count` (the rows the caller may see after role visibility and filters). Each service has one `...Page` method returning `{ rows, total }` with SQL `LIMIT`/`OFFSET` and a final id tiebreak; the old method delegates where something still calls it, and `expireDue()` still runs first. The referral queue's order is now computed in SQL (the old JavaScript sort could not page). Bodies are unchanged without parameters, so an array stays an array. Consent records keep their 200-row cap without `limit`.
- Not paged, on purpose: products, applicants, override reasons, approvers, rule-set versions (the screen needs them all), one case's history, consents and documents, reports, the reconciliation report.
- Staff console: the BFF copies `X-Total-Count` back to the browser; `apiPage`, paged resources and hooks (keys keep their old roots so the existing invalidations refresh every page); `usePaging(name?)` keeps `page` and `size` (or `<name>Page`, `<name>Size`) in the address through `window.history`; `Pagination` in `packages/ui` with the shared `Select` (moved there from the app primitives, which re-export it). The booking queue sends one `status`-filtered request per group and shows one pager per group.
- `scripts/walkthrough-applications.mjs` creates applications through the public API for walkthroughs; it is not a seeder.

## Built in S15a (booking and list fixes)

- `apps/backoffice`: the applications list, the booking queue and the Booking failed panel take amount and tenor from `loanTerms` (`lib/shared/case-model.ts`): the offer once there is one, else the request. The list route already carried `offer`; no DTO changed.
- Roles: `prepare_booking` belongs to loan ops only. `RolesGuard` reads the `@Roles` decorator, not `ROLE_ACTIONS`, so the prepare route is `@Roles('loan_ops')` and `BookingService.prepare` repeats the check with `can`; the supervisor approves. The same-user refusal on approval stays as a backstop (A-S15A-1 supersedes A27).
- The booking nav entry and the `/booking` page guard follow `view_accepted_applications` (loan ops and the supervisor), so the supervisor still lands on the queue.

## Deployment (develop environment)
- Console on Vercel, API and PostgreSQL on Render, both free plans, built from `develop`. `render.yaml` has one block per environment (`projects`, `whitebank`, `environments`); each names itself with `APP_ENV` (`develop` or `staging`), required in production mode by the API and the console, which shows a small environment label and an error page naming a missing setting. `NODE_ENV=production` is Node's mode, not an environment name.
- The API start command (`scripts/render-start.sh`) migrates with retries, runs the tracked seeders, then serves. CI dry-runs both on a throwaway database. `DEMO_MODE` is true for develop so the failure cases can be shown.
- The browser calls only the console's origin; its server routes hold the session cookie and call the API (`API_BASE_URL`), so the API sends no CORS headers. Runbook: [deployment.md](deployment.md).

## Known technical limitations
- The per-call timeout does not cancel work already running: a slow-but-alive core call keeps writing on the booking transaction while a retry reads, so a real core adapter must be idempotent and atomic on its side. A booking approval can hold its transaction and the application row lock for up to the bounded attempts (about 6.6 s with the defaults).
- The simulator switches live in one API process and reset on restart; no persistence, no circuit breaker, no reconciliation job. The reconciliation report (S6c) checks our own records only, not the core, and has no tenant predicate, paging or range (docs/deferrals.md).
- An application whose decision step crashes unexpectedly stays Submitted; no sweeper picks it up.
- Idempotency and locking assume a single Postgres instance; no distributed locks, no outbox or reconciliation job.
- Config is seeded and versioned in the database but there is no editor or maker-checker for config.
- History immutability is by API design and a DB trigger, not tamper-evident.
- Every route is rate limited per client IP by @nestjs/throttler (THROTTLE_LIMIT per THROTTLE_TTL_MS, default 600 per minute; sign-in 10 per minute per username), answering 429; the counters are in memory per API process and callers behind a shared egress such as the Vercel BFF share the per-IP limit, which is why it is generous and the sign-in count includes the username; no MFA; no field-level encryption.
- Expiry is applied by a sweep on reads and actions, so a GET writes and a report computed from SQL alone can count an expired offer until the next read; a scheduler would remove both (S2b).
- The duplicate-open-application check is application-level, so two simultaneous submits could both pass; a partial unique index needs a migration and was left out in S1.
- PUT, PATCH and DELETE on the decision resource answer 404 problem+json, not 405.
- The booking approval calls the simulated core inside the transaction (ADR-004 R3); recovery from a partial failure is the safe retry above.
- No persona can score exactly 699, 599 or 600 (all scorecard values are even); those band edges are tested at unit level on a copy of the rule set.
- The UI proxy tests are mocked; a route the screens need but the allow-list lacks is caught only by walking the app (it was, in S1). A browser end-to-end suite is out of scope unless time allows.
- The apps import packages/* from dist; use pnpm dev for watch builds.
- List reads are offset-paged with a separate `count(*)`; there is no index on `applications.status` or `created_at`, and the total and the page are two reads, so a total can be one off for a moment. Measured only on 78 rows (25 ms); the index decision waits for a load test (S11).
