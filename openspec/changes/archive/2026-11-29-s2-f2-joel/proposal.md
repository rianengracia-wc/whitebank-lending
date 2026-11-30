## Why

Slice S1 booked an auto-approved loan end to end (flow F1, Maria). A bank also needs the path where the rules cannot decide alone: a thin-file applicant (Joel Reyes, PHP 200,000) is referred, a loan officer recommends a counter-offer (PHP 120,000 over 36 months), an approver approves within her authority limit (PHP 1,000,000), and the approved terms, not the original request, are booked. This is Mechanics challenge area CH-4 (referral review and approval, authority limit, override reason) and slice S2 of `docs/PLAN.md`.

The product owner also moved tenant branding and localisation (`LND-PLT-003`) into the MVP on 2026-11-29. It goes first in this slice so every new screen is built theme-ready and no component hard-codes a colour, a currency or a locale.

Ticket: none (this project uses no ticket keys). Requirements: LND-WF-002, LND-WF-003, LND-WF-004, LND-WF-006, LND-WF-009, LND-DEC-006, LND-AIS-011 and LND-PLT-003 (LND-NFR-007, LND-BKG-002 and LND-CMP-011 are touched); acceptance criteria `docs/acceptance/f2-referral.md` (AC-F2-01 to 24) and `docs/acceptance/plt-theming.md` (AC-PLT-01 to 09).

## What Changes

- **Referral routing.** The decision engine gets named referral triggers (thin file, amount above the limit, grey-zone band). A thin file is referred, never auto-approved, and the case carries a named primary trigger. Joel's case becomes Referred with score 612 (grade C). A new rule-set version (v2) carries the triggers; applications already pinned to v1 keep v1.
- **Recommendation.** A loan officer records approve, decline or counter-offer on a Referred case (amount and tenor inside product limits). A recommendation that differs from the automated outcome (an override) needs a reason code and a free-text rationale. The case becomes Recommended.
- **Approval within authority.** The approver approves or declines a Recommended case. The amount limit per approver comes from the rule-set configuration pinned to the application (ADR-003 R3, so an in-flight application keeps its limit) and is enforced in the API (boundary: limit and limit + 0.01). Above the limit the approval is blocked and the case becomes Escalated. An approver cannot approve without a recommendation or her own recommendation; the officer and loan ops cannot approve.
- **Counter-offer through booking.** After approval the approved terms are the offer. Acceptance is possible only after approval. Booking (the F1 maker-checker, idempotent flow) uses the approved terms: principal, tenor and schedule.
- **Role queues.** A referral queue for the loan officer and a queue for the approver. Visibility changes: an approver sees only cases that have a recommendation (this replaces assumption A28 for approvers).
- **Case history** records every step across all four roles, including the override reason.
- **Tenant branding and localisation.** A versioned tenant settings record (name, logo, theme colours, locale, currency, date format, time zone) seeded for WhiteBank, served by an authenticated `GET /tenant-config` (the sign-in screen uses the default theme until ADR-003 R1 is amended), applied by the console as CSS variables before first paint, with shared money and date formatters that read the settings and keep money an exact decimal string. Invalid settings fall back to the default theme.
- **Screens** (each shaped with `impeccable` before it is built, checked with `docs/ui-checks/layout-check.md` at 375, 768, 1280, 1920 and 2560 px, and critiqued): referral queue, case review with recommendation, approver queue, approver case with the request and counter-offer side by side, offer and acceptance, and a shared history panel.
- No **BREAKING** change to F1: Maria's journey, tests and rule-set v1 decisions are unchanged and re-verified.

What is cut (the Partial status of each requirement, see `docs/ROADMAP.md`): work queues are role queues only (no assignment rules); the SLA is an informational timer with no breach alerts; the approval matrix is a per-approver amount limit with no risk-grade dimension; the case view has no documents; acceptance is staff-marked and simulated; override capture stores the reason code and rationale with no monitoring feed; tenant settings are seeded rows with no editor, no translated UI text and no per-tenant fonts. Information requests to the borrower, bank statement analysis, real e-signature and a credit committee stay deferred. The bureau outage, safe retry and F6 belong to S3; this slice leaves their failure switches and ports in place.

## Capabilities

### New Capabilities
- `referral-routing`: named referral triggers on the decision, a Referred status with a primary trigger, and the officer's referral queue (AC-F2-01 to 05).
- `case-recommendation`: the officer's recommendation, counter-offer validation, override reason capture (AC-F2-08 to 11, 24).
- `approval-authority`: per-approver limit from configuration, approve or decline, escalation above the limit, maker-checker on the override, role denials (AC-F2-12 to 17).
- `counter-offer`: the approved terms become the offer; acceptance only after approval (AC-F2-18).
- `tenant-theming`: tenant settings, `GET /tenant-config`, theme applied by the console, tenant-aware formatters, fallback (AC-PLT-01 to 09).

### Modified Capabilities
- `access-control`: case visibility per role extended to the approver and the referral statuses (AC-F2-04, 07).
- `credit-decisioning`: referral triggers are named and configurable, the reason-code catalogue grows from seven to eight codes (RF_THIN_FILE), and a new rule-set version carries the triggers and the authority limits (AC-F2-01 to 03, 05, 14).
- `loan-booking`: the offer can come from an approval, and booking uses the approved terms (AC-F2-18 to 20).
- `case-history`: the referral, recommendation, escalation and approval steps are recorded with their actors and the override reason (AC-F2-21).
- `staff-workspace`: new screens, role landing and navigation for the approver, wider width checks (AC-F2-06, 22, 23, 24).
- `external-ports`: Joel's simulated thin-file persona (AC-F2-01).

## Impact

- Packages: `packages/core` (statuses, actions, DTOs, formatters), `packages/contracts` (unchanged ports), `packages/base` (decisioning, a new recommendations and approvals module, tenant settings module, migrations), `apps/api` (module wiring, `GET /tenant-config`), `apps/backoffice` and `packages/ui` (screens, theming, shared formatters). `apps/web` and `apps/admin` stay empty.
- Data: new tables for recommendations, approvals and tenant settings (each recommendation and approval references the decision record it answers, ADR-005 R3); new columns for the approved terms on the application; rule-set v2 seed, which also carries the per-approver authority limits and the referral triggers. NUMERIC(18,2) and decimal strings throughout (ADR-001).
- API: new routes for the queues, the recommendation, the approval, the decline and `GET /tenant-config`; the route list test and the OpenAPI document grow accordingly.
- **Open decision for the product owner (not blocking):** theming the sign-in screen needs `GET /tenant-config` to be reachable before sign-in, but ADR-003 R1 allows only `GET /health` and sign-in to be open. In this slice the route requires a sign-in like every other route, signed-in screens get the settings from the server layout with the session token, and the sign-in screen uses the default theme. If the product owner amends R1 later, making the route open is a one-line change plus a spec update. Agents do not edit `docs/adr/`.
- Assumptions A31 to A37 are added to `docs/assumptions.md`; A28 is superseded for the approver.
- Docs and process: `docs/architecture.md` (state machine, limitations), `docs/STATUS.md`, `docs/ai-evidence.md`; the S2 UI follows `PRODUCT.md`, `DESIGN.md` and `docs/ui-reference/s2-prototype-notes.md`.
