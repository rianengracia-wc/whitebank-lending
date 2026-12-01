# Plan

Deadline: Tuesday 1 Dec 2026, 12:00 noon. Updated Monday 30 Nov. Scope: the MVP builds only `apps/api` and `apps/backoffice` (plus packages). Specs: acceptance in docs/acceptance/, assumptions in docs/assumptions.md.

Full phase plan covering all 139 PRD requirements: [ROADMAP.md](ROADMAP.md). S0 to S4 are the core MVP slices below. On 2026-11-29 the product owner decided that any requirement from the later phases (S5 onward) that we build before the deadline counts as MVP scope; those are the extra slices below, each a cut of a roadmap phase (whole requirements only). What is not built is listed in [deferrals.md](deferrals.md).

## Out of MVP
apps/web, apps/admin, borrower apps, collateral, e-sign, AI model (cold-start scorecard instead), and everything in [deferrals.md](deferrals.md). The slice plan is `openspec/slices.json` (read by `scripts/run-slices.mjs`). The dev environment is deployed (S4b, [deployment.md](deployment.md)); the video is still to be recorded.

## Slices
| Slice | Content | Priority | Depends on |
|---|---|---|---|
| S0 Skeleton | Monorepo scaffold, API health endpoint, DB connection with empty migrations, backoffice shell, CI on GitHub Actions running lint/test/build only for touched packages. No seeded users, no containers, no deployment. | P0 | none |
| S1 F1 Maria | Opens with login, roles, seeded users (loan officer, approver, loan ops, loan ops supervisor as booking checker). Then intake, decisioning (knockouts, scorecard, bands, reason codes, immutable versioned decision record), simulated core booking with exact decimal schedule, idempotent booking, case history. AC: f1-auto-approve.md. Largest MVP slice (34 requirements in ROADMAP.md, because cross-cutting ones land where first satisfied); fallback if it runs long: split into "foundation and decisioning" and "booking". | P0 | S0 |
| S2 F2 Joel | Referral, case review, recommendation with override reason, authority limits (approver Rina PHP 1,000,000), maker-checker, counter-offer PHP 120,000 over 36 months, and tenant branding and localisation (LND-PLT-003, wave 1; moved into the MVP by the product owner on 2026-11-29). AC: f2-referral.md, plt-theming.md. | P0 | S1 |
| S3 Hardening | Bureau outage routes to referral, safe retry of booking, F6 Ramon sanctions decline, remaining invalid-input and role tests. AC: s3-hardening.md. The bureau-outage-to-referral case and its test are mandatory (Mechanics 6.1). | P1 | S2 |
| S4 Deliverables | Design notes (4 to 6 pages), AI evidence, e2e Playwright for F1 and F2 only if time allows. Deployment (S4b) is done; the video walkthrough is still to be recorded. | P2 (notes and evidence are needed for submission, so write them alongside; only e2e and polish are P2) | S2 (notes alongside all slices) |
| S2b Withdrawal and expiry | LND-WF-012, staff only (done): a loan officer withdraws or cancels an open case with a reason; a seeded offer validity (7 days) expires unaccepted offers; Withdrawn, Cancelled and Expired are terminal and free the duplicate check. AC: s2b-withdrawal-expiry.md. | P2 extra | S3 |
| S3b Escalation demo | A seeded approver with a low authority limit (PHP 100,000) so escalation can be shown, and the replay test over offered terms. Done. | P1 | S3 |
| S4b Deployment | Deploy the staff console to Vercel and the API with PostgreSQL to Render, as code plus a runbook and a post-deploy smoke test. Built: `render.yaml` per environment (`APP_ENV` develop or staging), `apps/backoffice/vercel.json`, a smoke test and a CI dry run of migrations and seeders; deployed from `develop`. | P0 for submission | S3 |
| S10a Reports | Origination funnel, turnaround and SLA, decision mix (LND-RPT-001 to 003) and the related-party referral trigger (LND-CMP-006). Done. | P2 extra | S3 |
| S9a Rule-set publish | Rule sets versioned and published under maker-checker with effective dates (LND-DEC-003), with draft, review, publish and rollback. LND-PC-005 (all configuration) is deferred whole. | P2 extra | S3 |
| S10b Consent management | Versioned, revocable consent (LND-CMP-001): four consent types, six blocked actions, an append-only event log. | P2 extra | S3 |
| S5a Case documents | Document checklist (LND-PC-004), upload validation with a simulated virus scan (LND-DOC-001), checklist tracking (LND-DOC-003), versioned immutable storage (LND-DOC-006). | P2 extra | S3 |
| S8a Collections core | Delinquency feed and buckets (LND-CLX-001), collector queue with contact log and promise to pay (LND-CLX-004), contact rules (LND-CLX-007). Staff only, simulated delinquent loans. | P2 extra | S3 |
| S9b Decision test harness | Rule sets against historical applications (LND-DEC-004). Done. | P2 extra | S9a |
| S5b OCR and mismatch | OCR with mismatch flags (LND-DOC-002). Done. | P2 extra | S5a |
| S8b Booked loans into collections | The feed reads loans booked through the simulated core, with a demo missed-installment switch, so F1 reaches collections. Built; criteria in `docs/acceptance/s8b-booked-loans-collections.md`. | P2 extra | S8a |
| S9c Holiday calendars | Seeded holiday calendar, business-day SLA (LND-PLT-005). Done. | P2 stretch | S3 |
| S10c Collections performance report | LND-RPT-005, GET only, for the supervisor (LND-RPT-004 dropped whole, see deferrals.md). Done. | P2 stretch | S8a |
| S6c Booking reconciliation report | LND-BKG-005 rest, GET only, for loan ops and the supervisor, on the Booking failed screen (comparison against the core dropped whole, see deferrals.md). Done. | P1 | S3 |
| S12a Failure switch buttons | Buttons on the Demo page for the core and bureau failure switches (outage for 3 calls) and Clear all failures, with the switch state, so the demo no longer needs `curl`. Console only; criteria in `docs/acceptance/s12a-failure-switch-ui.md`. | P2 extra | S3, S8b |
| S13a Sign-in redesign | The staff sign-in screen as a split layout with a role dropdown and a typed password, no environment label on it (kept in the signed-in shell); console only, no API change. Done. | P2 polish | S3 |
| S14a List pagination | Optional `limit`, `offset` and `X-Total-Count` on nine list routes, a shared pager and URL-held page state on the nine list screens (LND-NFR-002 and LND-NFR-004 groundwork, both still Partial or Deferred). Done. | P2 polish | S3 |
| S15a Booking and list fixes | A counter-offer case shows its offered terms in every list row, and loan ops prepares while the supervisor only approves (a booking the single supervisor prepared could not be approved by anyone). Done. | P2 polish | S14a |

**Scope rule for every slice.** Choose fewer requirements, never half of one. A requirement that is in a slice is implemented completely: backend rules, role guards, the screen where one is needed, case-history entries, and a test per acceptance criterion. A requirement that cannot be finished in the time is dropped whole and listed in [deferrals.md](deferrals.md); nothing is cut silently inside a requirement. Extra slices must leave the F1, F2 and F6 acceptance suites unedited and green. Anything not merged by Monday evening is dropped.

Suggested time boxes (adjust): S0 Sat afternoon, S1 Sat evening to Sun midday, S2 Sun afternoon to evening, S3 Mon morning, S4 Mon afternoon, buffer and submission Tue morning. If S2 slips, cut in this order: e2e specs, S3 extras (F6 decline, extra invalid-input tests), polish. Never cut: the bureau-outage-to-referral case with its test and the safe-retry booking test (required by Mechanics), the design notes, and the AI evidence.

## Parallelism
Safe:
- S0: shared UI shell and tokens (packages/ui, backoffice shell) in parallel with API health, DB and CI.
- S1: simulators (bureau, core) in parallel with decision rules and scorecard, both against port interfaces in packages/contracts.
- Per slice: backoffice UI after the API contract (DTOs, OpenAPI) is fixed, in parallel with API tests.
- Docs alongside any slice.
Not parallel: features across slices; S2 starts only when S1 definition of done is met.

## Definition of done per slice
1. Every acceptance criterion in scope has a passing test named with its AC id, covering success, invalid input and unauthorized.
2. CI is green.
3. docs/STATUS.md updated.
4. The change's design.md lists assumptions, trade-offs and worth-adding items.
5. ADRs written for decisions taken.
6. AI evidence lines logged (task, context, output reviewed, verification, correction).
7. docs/architecture.md and other docs match reality.
8. Process per AGENTS.md: spec, propose, verify, apply, /spec-review, manual test, /code-review.
9. Any UI in the slice works at phone and desktop widths (Mechanics requires a responsive application).

## Test strategy
Jest for API. Vitest for frontend unit tests (Zod validation, status mapping, money formatter, role-based rendering). The API sends money as decimal strings.

## Flags for the product owner (files not edited by the analyst)
1. ADR-001 R2 needs amending: the simulated core adapter behind the port counts as "the core", otherwise the schedule calculation in this repo violates R2. Proposed wording: "Schedules are computed only inside the core adapter behind the contracts port (simulated in the MVP); lending code never calculates them."
2. AGENTS.md should note that the MVP builds only api and backoffice (web and admin stay empty), so agents do not scaffold them.
3. openspec/config.yaml context lists web and admin; consider the same note.

## Risks
- Time: 3 days for 2 flows; mitigation is P-ordering above.
- The dev environment exists (Render and Vercel, free plans): a free Render database expires 30 days after creation, and a free API sleeps after about 15 minutes idle, so warm it before the demo (see [deployment.md](deployment.md)).
- Scorecard and interest method are assumptions (A3, A5); change them early rather than late.
- S0 forbids containers while NFR-015 (containers) is deferred to S11. If the dev environment needs a container, S0 or S4 changes.
- S1 is the largest slice; see its split fallback.
