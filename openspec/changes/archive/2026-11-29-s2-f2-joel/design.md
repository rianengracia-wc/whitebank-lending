## Context

S1 delivered flow F1 end to end. The pieces S2 builds on already exist: `decide(inputs, ruleSet)` already refers on the grey-zone band (RF_GREY_ZONE) and on an amount above the automatic limit (RF_AMOUNT_ABOVE_LIMIT); Joel Reyes exists as a simulated persona (thin file, score 612); statuses, role actions and case visibility live in `packages/core`; booking, history and the decision record are append-only and transactional. What is missing: the thin-file trigger and a named primary trigger, the Recommended, Approved and Escalated states, recommendations and approvals as records, per-approver authority limits, offer terms separate from the request, approver visibility (assumption A28 lets approvers see everything), and tenant theming. `LND-PLT-003` moved into the MVP on 2026-11-29. `PRODUCT.md`, `DESIGN.md` and the layout check are now a gate for every screen.

## Goals / Non-Goals

**Goals:**
- F2 end to end: referral, recommendation with override reason, approval within an authority limit, escalation above it, counter-offer through booking on the approved terms.
- Rules enforced in the API: authority limit, maker-checker on the override, role denials, visibility.
- Tenant branding and localisation from versioned configuration, with a safe fallback, applied before first paint.
- New screens built to the design contract, theme-ready, and checked at five widths.
- F1 unchanged: Maria's decision replays identically under rule set v1.

**Non-Goals:**
- Credit committee, a higher authority for Escalated cases, return-to-officer, information requests, bank statement analysis, real e-signature.
- SLA breach alerts, assignment rules, risk-grade approval dimensions, monitoring feed for overrides.
- A settings editor, translated UI text, per-tenant fonts, runtime multi-tenancy.
- The S3 failure paths (bureau outage, safe retry, F6); their switches and ports stay in place.

## Decisions

**1. State machine.** `APPLICATION_STATUSES` gains Recommended, Approved and Escalated (Referred and Declined exist).

| From | To | Who | Rule |
|---|---|---|---|
| (new) | Auto-approved, Referred, Declined | system | `decide` on submit; a thin file refers (D5) |
| Referred | Recommended | loan officer | a recommendation with reason code and rationale |
| Recommended | Approved | approver | amount at most her limit; not the recommender |
| Recommended | Declined | approver | reason code and rationale |
| Recommended | Escalated | approver (blocked attempt) | amount above her limit; atomic with the 403 |
| Auto-approved, Approved | Offer accepted | loan officer | simulated acceptance (A9) |
| Offer accepted | Pending booking approval | loan ops, supervisor | F1 |
| Pending booking approval | Booked | supervisor, not the preparer | F1 |

Escalated has no outgoing transition in S2 but stays open for the duplicate-application check (a higher authority acts in a later slice). Alternative considered: Escalated as closed; rejected because it would let the same applicant open a second case for the same product while the first waits for a decision.

**2. Data model (migrations in `packages/base`, snake_case names).**
- `applications` gains `offered_amount NUMERIC(18,2)`, `offered_tenor_months`. Auto-approval sets them from the request, and existing rows are backfilled, so booking always reads the offer. The requested amount and tenor are never updated.
- `recommendations` (one per application, unique): the decision record it answers, decision (approve, decline, counter_offer), amount and tenor (counter-offer only), reason code, rationale, author, time. Immutable (the append-only trigger pattern of `case_history`). Human decisions are separate rows that reference the decision record and never modify it (ADR-005 R3).
- `approvals` (one per application, unique): the decision record it answers, outcome (approved, declined, escalated), approver, amount, limit applied, reason code and rationale for a decline, time. Immutable.
- Authority limits are part of the rule-set configuration, not a table: `RuleSetConfig.authorityLimits` maps an approver user id to a maximum amount (a decimal string). The limit applied to an application is the one in the rule set pinned to it (ADR-003 R3, PRD P1: an in-flight application keeps its configuration version). A user with no entry cannot approve. Seeded in v2: Rina PHP 1,000,000.00. Alternative considered: a per-user versioned table with the latest row applying; rejected because it would make a Recommended case change outcome when the table changes, which ADR-003 R3 forbids.
- `override_reason_codes`: seeded code and staff text (OV_MITIGATING_FACTORS, OV_RELATIONSHIP, OV_POLICY_EXCEPTION, OV_DATA_CORRECTION, OV_OTHER).
- `ruleset_versions`: a v2 row whose config adds `referral: { triggers: [...] }` and `authorityLimits`. `RuleSetConfig.referral` is optional: a v1 config without it keeps exactly today's behaviour, so every v1 decision replays unchanged. New applications pin the latest version (v2); the decision reason catalogue gains RF_THIN_FILE with staff and borrower text.
- `tenant_settings`: tenant, version, active flag, product name, logo URL (nullable), theme colours (JSON), locale, currency, date style, time zone. Seeded for WhiteBank.
- Seed data: Joel Reyes as an applicant and simulated customer, the override reasons, tenant settings, rule set v2 (with the authority limit).

**3. API.** New: `GET /queues/referral` (loan officer), `GET /queues/approval` (approver), `POST /applications/:id/recommendation` (loan officer), `GET /applications/:id/recommendation`, `POST /applications/:id/approval` and `POST /applications/:id/decline` (approver), `GET /override-reasons` (loan officer), `GET /tenant-config` (any signed-in role, see D10). Changed: `accept-offer` also accepts Approved; the application DTO gains `offer` beside the request, `referral` (primary trigger and triggers), `recommendation`, `approval` and, for the approver only, her `authorityLimit`. Every new route has `@Roles` (default-deny) and a row in the exact route list test and the proxy allow-list; no new route is open.

**4. Escalation is atomic with the refusal.** The approval handler runs one transaction: lock the application row, check status, recommendation, maker-checker and limit. Above the limit it writes the `approvals` row (escalated), the status and the history entry, commits, and only then throws 403 with the limit in its message. Alternative considered: answer 200 with an outcome field; rejected because AC-F2-13 asks for a clear block, and a 403 reuses the existing problem+json path in the UI.

**5. Referral triggers in `decide`.** After the knockouts and the score, the triggers of the pinned rule set are evaluated and listed in priority order (thin file, amount above the limit, grey zone). Any trigger refers, except that a score under the decline threshold still declines and a knockout still declines. The first trigger is the primary trigger, returned on the decision DTO. `decide` stays a pure function.

**6. Authority and maker-checker.** The limit is read from the application's pinned rule set and compared with the decimal `Money` type, never floats. The approver must differ from the recommendation's author (defence in depth: today only officers can recommend, so the test inserts a recommendation authored by Rina directly). The officer, loan ops and the supervisor are refused at the guard (`@Roles`) and again in the service.

**7. Visibility.** One predicate in the applications service: the officer sees all; the approver sees applications that have a recommendation; loan ops and the supervisor see Offer accepted or later. List, detail, decision, history and recommendation reads all use it. This supersedes assumption A28 for the approver.

**8. Booking on the offer.** `BookingService` reads `offered_amount` and `offered_tenor_months` for the core call and the checks; nothing reads the request after approval. Idempotency, maker-checker and agreement are untouched, and the F1 journey test stays as the regression guard.

**9. Tenant theming.**
- Defaults live in `packages/core` (`DEFAULT_TENANT_SETTINGS`), so the console always has a theme.
- The Next server layout fetches `GET /tenant-config` with the session token (short cache), validates it, and writes the theme colours as CSS variables on `<html>` in the first response; `globals.css` holds only the default values. Mapped variables: primary, accent, accent-ink, sidebar, ring; status colours are fixed.
- Validation (shared, in `packages/core`): colours parse, currency and locale are known to `Intl`, and these pairs meet 4.5:1: white on primary, accent-ink on paper, accent-ink on surface, sidebar-foreground on sidebar. An invalid record yields the default theme and a log line that names the failed check, not the values. Both the API and the console run the same validator.
- Formatters in `packages/core` (`formatMoney`, `formatDateTime`, `formatRate`) take the settings. Money formatting never converts the value to a number: the grouping and decimal symbols come from `Intl.NumberFormat(locale).formatToParts(1234567.5)` and are applied to the digit string. Limitation: three-digit grouping only (no lakh grouping). PHP with en-PH must reproduce today's output; the existing tests are the oracle.
- The console exposes the settings and formatters through one provider (`useFormat()`); components never call `Intl` or write a currency. A guard test scans `apps/backoffice/components` and `packages/ui` for hard-coded currency codes and direct `toLocale*` or `Intl` calls.
- The API uses the tenant time zone for business dates (`manilaDate` becomes `tenantDate(now, timeZone)`).

**10. `GET /tenant-config` stays inside ADR-003 R1.** R1 allows only `GET /health` and sign-in to be open, so in this slice the route is guarded like every other route (`@Roles` for all four roles) and returns branding and formatting only. The server layout calls it with the session token, so every signed-in screen is tenant-themed. The sign-in screen, which has no token, uses the built-in default theme (AC-PLT-06 covers the fallback). If the product owner later amends R1 to open the route, the change is one decorator, one route-list entry, one spec requirement and one constant in the layout. Alternative considered: opening the route now and amending the ADR in the same slice; rejected because agents do not edit ADRs and the amendment is not approved.

**11. Frontend structure (web-conventions, AGENTS.md).** Components render. `lib/resources.ts` gains the new calls and `lib/queries.ts` the hooks (queues, recommendation, approval, decline, tenant config). Pure functions in `lib/` carry the logic: `referral-model.ts` (trigger wording, SLA elapsed, headroom, request-versus-offer differences), the recommendation form schema and error mapping, and the next-action rules by status and role. Each is unit-tested without rendering. Screens, in this order of build: referral queue, case review with recommendation form, approver queue, approver case (request and counter-offer side by side, recommender, rationale, limit, block and Escalated state), offer and acceptance, shared history panel. Each is shaped with `impeccable` before it is built, then passes `docs/ui-checks/layout-check.md` and the real-API walkthrough.

## Risks / Trade-offs

- [A refused approval that still changes state surprises a reader] -> One transaction, a test for the boundary and the history entry, and the behaviour written into the spec and the API README.
- [Rule set v2 changes decisions] -> `referral` is optional in the config, v1 replays identically, a test replays Maria's stored decision, and new applications pin v2 explicitly.
- [`Intl` output differs between Node and browsers] -> Only the symbols are taken from `Intl`; tests fix locales and compare exact strings; PHP en-PH has regression tests against today's output.
- [A tenant theme that is unreadable] -> Contrast validation with fallback; the validator is unit-tested against known good and bad pairs.
- [The sign-in screen cannot be tenant-themed] -> It uses the default WhiteBank theme; the route can be opened later with an ADR-003 R1 amendment (D10).
- [Many parallel agents touch shared files] -> Wave 1 (contracts, migrations, module wiring, statuses and actions) stays in the main session; agents report the change they need.
- [Time: two days for S2, S3 and the deliverables] -> Must criteria first; Should criteria (AC-F2-02, 04, 05, 17, 21, 22, 23, 24 and AC-PLT-03, 06, 09) go in the last wave and are marked droppable.

## Migration Plan

Two migrations: `referral_and_approval` (offer columns with backfill, `recommendations`, `approvals`, `override_reason_codes`, immutability triggers; the authority limits are seeded in rule set v2, not in a table) and `tenant_settings`. `down` drops them in reverse. Seeds are idempotent. Rollback is `migration:revert` twice; existing F1 data is unaffected because the new columns are backfilled from the request.

## Open Questions

- Whether to amend ADR-003 R1 later to open `GET /tenant-config` so the sign-in screen can be themed (product owner; not blocking).
- Whether an Escalated case should ever be actioned by a higher authority in a later slice (assumed yes; no work in S2).
- Whether the approver should also see Auto-approved cases that were never referred (assumed no, A28 superseded).
