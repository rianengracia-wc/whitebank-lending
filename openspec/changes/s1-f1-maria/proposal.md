# Proposal

Ticket: none (this project has no ticket keys). Slice S1 in `docs/PLAN.md`, flow F1: Maria Santos, PHP 150,000, auto-approved and booked. Acceptance criteria: `docs/acceptance/f1-auto-approve.md` (AC-F1-01 to AC-F1-32; 24 Must, 8 Should). PRD requirements (34, many Partial; the cut is stated in `docs/ROADMAP.md` S1): LND-PC-001, 002, 006; INT-002, 005, 006, 007; WF-001, 005, 011; BKG-001, 002, 003, 004; PLT-001, 004; DEC-001, 002, 005, 007; AIS-001, 002, 003, 004; IH-001, 004, 007, 008; NFR-007, 008, 009, 011; CMP-010, 011.

## Why

S0 gave us a running workspace with nothing in it. The challenge asks for one thing above all: a loan that goes from application to booking, decided by deterministic rules, with roles and maker-checker enforced on the backend, exact money, and booking that cannot happen twice. F1 is the simplest complete version of that journey, and everything in S2 (referral and approval) and S3 (failure handling) builds on its spine: sign-in and roles, intake, the decision pipeline and its immutable record, the simulated core, and case history. We build it as one change so the flow can be tested end to end as soon as it lands.

## What Changes

- Staff sign in with seeded demo users; every route is closed by default except `GET /health` and sign-in; permissions are enforced on the server by role (loan officer, approver, loan ops, loan ops supervisor).
- A loan officer captures an application for a seeded applicant against the seeded personal loan product, with amount and tenor checked against the product limits and all three consents recorded; the rule-set version in force is pinned to the application.
- Submitting an application decides it at once: knockout rules, then a cold-start scorecard, then decision bands, with reason codes and an immutable, versioned, reproducible decision record. Maria scores 742 (A) and is auto-approved.
- External systems (credit bureau, KYC/AML, core banking, disbursement) are reached only through ports in `packages/contracts`, each with a deterministic simulated adapter that labels its output as simulated. The failure switches arrive in S3; the adapter interface leaves room for them.
- An approved offer is accepted (a simulated staff action), loan ops prepares a booking, and the loan ops supervisor approves it as a different user. The simulated core creates the loan account, an exact schedule and a disbursement; booking is idempotent on a client-supplied key.
- Every state change appends to an append-only case history. Every error is RFC 9457 problem+json.
- The staff UI gains sign-in, role-based navigation, the application form, the case view and the booking screens, usable at phone and desktop widths.
- Carried over from the S0 review: the request log records the route pattern instead of the raw path; `migration:revert` gets an environment guard; the S0 "empty shell with a placeholder" requirement is replaced by real navigation, a skip link and an `h1` on every page.
- Out of scope: referral review, recommendation, override, authority limits and counter-offer (S2); outage routing, safe-retry demonstration and the F6 decline (S3); e2e specs, deployment and the video.

## Capabilities

### New Capabilities
- `access-control`: sign-in with demo credentials, default-deny on every route except the health probe and sign-in, server-side role permissions, and case visibility by role.
- `application-intake`: capturing an application, validating it against the product limits, recording three consents, rejecting a duplicate open application, pinning the rule-set version, and persisting it.
- `credit-decisioning`: knockouts before the score, the cold-start scorecard, decision bands and the maximum auto-approval amount, reason codes with borrower-safe text, the immutable versioned decision record, and reproducibility.
- `external-ports`: the bureau, KYC/AML, core and disbursement ports with deterministic simulated adapters, simulated labelling, and stored raw responses.
- `loan-booking`: the offer and its simulated acceptance, booking prepared by loan ops and approved by a different supervisor, the exact schedule, the simulated disbursement, agreement across records, idempotency, and exact money on the wire.
- `case-history`: an append-only history of every state change with actor, action, time and before and after status.
- `api-errors`: RFC 9457 problem+json for every error, including field-level errors, with no internals or personal data.
- `staff-workspace`: the staff UI for sign-in, role-based navigation, the application form, the case view with plain statuses and confirmation, and the booking screens, responsive at phone and desktop widths.

### Modified Capabilities
- `platform-health`: the request log line records the route pattern instead of the raw path, so ids in paths never reach the logs.
- `delivery-pipeline`: `migration:revert` refuses to run unless the environment allows it.
- `backoffice-shell`: the requirement that the root shows only a placeholder and no lending action is removed (replaced by `staff-workspace`); the width and not-found requirements stay.

## Impact

- New code in `apps/api` (auth, application, booking, history and error handling modules wired into the app), `packages/base` (entities, the first real migration, seeds, decisioning, simulated adapters, booking), `packages/core` (DTOs, enums, guards, problem+json filter), `packages/contracts` (the ports), `apps/backoffice` and `packages/ui` (screens and navigation).
- New dependencies: `@nestjs/jwt`, `bcryptjs`, `class-validator`, `class-transformer`, `decimal.js`, `@nestjs/swagger`; none for the UI beyond what S0 added.
- New settings: `JWT_SECRET` (required, fails fast like `DATABASE_URL`); `.env.example` updated.
- Schema: the first real migration creates the application, decision, history, booking and simulated-core tables and the append-only triggers.
- Docs updated by this change: `docs/architecture.md` (built vs planned), `docs/STATUS.md`, `docs/ai-evidence.md`, and the ADR cross-references if any rule changes.
- Modules touched, and why: `PLT` (identity, roles, audit), `INT` (intake), `IH` (ports and simulators), `DEC` and `AIS` (decisioning), `BKG` and `WF` (booking, maker-checker, history), `NFR` and `CMP` (reproducibility, segregation of duties).
