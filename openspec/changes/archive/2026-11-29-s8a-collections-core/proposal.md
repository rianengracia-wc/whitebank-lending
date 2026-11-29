## Why

F7 (a delinquent loan worked by Collections) has no code. The PRD's collections module starts with a daily delinquency feed, a collector queue with a contact log and promises to pay, and contact rules that block calls outside permitted hours (LND-CLX-001, 004, 007). This slice builds F7 steps 1 and 2 for staff only, so a reviewer can sign in as Jun Ramos, see Teresa Villanueva (34 days past due) in the 31-60 bucket, log a call and a promise, and see a call at night refused. Everything after step 2 of F7 is cut (see below).

## What Changes

- New staff role `collections` (seeded user Jun Ramos, `jun`) that can do only the collections actions. No existing role gains or loses a permission.
- A delinquency feed port in `packages/contracts` with a simulated adapter over a seeded `sim_delinquent_loans` table and a failure switch (ADR-002 R3: outage, malformed; a failed load answers 503 and changes nothing). Four simulated delinquent loans are seeded, one per bucket, including Teresa Villanueva at 34 days past due. They are not linked to any F1, F2 or F6 application and are labelled simulated.
- Collection cases created from the feed by an explicit staff-triggered load (idempotent per loan), buckets 1-30, 31-60, 61-90, 90+, a bucket overview and a collector queue.
- An append-only contact log with outcome codes, and a promise to pay (amount, date, Open, Kept or Broken) tracked against later feed loads.
- Contact rules: permitted hours 08:00 to 19:00 Asia/Manila, at most one contact per case per day and three per rolling 7 days, enforced on the server by the server clock.
- A seeded, versioned collections configuration (v1) holding bucket bounds, hours, frequency and promise limits, with the version stored on each case and contact; no editor.
- A daily trigger (off unless enabled) that loads the feed once per Manila day, and an append-only case history (opened, contact, promise recorded, kept, broken, cured).
- Minimal staff screens in `apps/backoffice`: a Collections page (bucket overview, queue) and a case page (contact form, promise, log). Phone and desktop widths.
- One migration for six tables (the simulated feed, the configuration, cases, contacts, promises and the case history). No change to F1, F2 or F6 behaviour; their acceptance suites stay green and unedited.

Scope rule: each requirement in the slice is built completely; the slice is small because it has few requirements (CLX-001, 004, 007), not because any is partial. Deferred as whole requirements: CLX-002 strategies, CLX-003 reminders and notifications, CLX-005 restructuring and settlement with SS-007, CLX-006 agencies, CLX-008 write-off and recovery, CMP-009 fair-collection scripts and complaint logging. Not requirements of this slice: a configuration editor (S9), collector assignment, views for Credit Risk and Compliance, any borrower login or new top-level app. CLX-007 is read as the brief states it, permitted hours and frequency.

PRD: LND-CLX-001, LND-CLX-004, LND-CLX-007, F7 steps 1 and 2; LND-CMP-011 for the role limits; LND-IH-007 for the simulated labels. No ticket key (AGENTS.md says none in this project). Acceptance: docs/acceptance/s8a-collections-core.md (AC-S8A-01 to 27).

## Capabilities

### New Capabilities
- `collections`: the feed load, buckets, queue, case, contact log, promise to pay, contact rules and the narrow Collections role.

### Modified Capabilities
- `access-control`: "Case visibility follows the role" gains that the Collections role sees no application (MODIFIED, whole requirement restated).
- `external-ports`: adds the delinquency feed port with its simulated adapter and its failure switch (ADDED requirements; no existing requirement changes).

## Impact

- `packages/core` (`shared/roles.ts`: role, action, labels; DTOs and problem codes for collections), `packages/contracts` (feed port), `packages/base` (new `collections/` module, simulated feed adapter, entities, migration `1764006000000_collections`, seed data), `apps/api` (module wiring only), `apps/backoffice` (nav, two pages, `lib/collections-model.ts`, queries and resources).
- Tests that iterate roles or seeded users and need a check (not an edit of an F1/F2/F6 suite): `packages/core/src/shared/roles.spec.ts`, `apps/api/src/security/security.spec.ts`, `apps/api/src/acceptance/auth-and-roles.acceptance.spec.ts`, `apps/api/src/acceptance/s3/compliance-roles.acceptance.spec.ts`, `apps/backoffice/lib/nav.test.ts`. See design.md D1 for the conflict rule.
- Docs in the same PR: `docs/assumptions.md` (A-S8a-1 to A-S8a-3), `docs/STATUS.md`, `docs/ROADMAP.md` (S8a rows), `docs/architecture.md` if it lists modules.
- Existing databases get the new tables from the migration; the seeded users and loans need a reseed (the seed is idempotent and only inserts).
