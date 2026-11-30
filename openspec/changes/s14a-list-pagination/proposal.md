## Why

No list endpoint takes a paging parameter and every console list screen loads every row. `GET /applications` returns all applications to the case roles, the queues return every case in their status, and the console renders them all. That is fine for the seeded demo data and fails at the volumes the PRD plans for (LND-NFR-004: 10,000 applications a day; LND-NFR-002: API under 500 ms p95, both still Partial or Deferred in docs/ROADMAP.md): the payload, the per-row joins in `load()` and the screen all grow with the table. No PRD requirement asks for paging by name; this is the NFR groundwork the final review found missing. Specs read for this: staff-workspace (the queue and consent-records requirements) and consent-management (the 200-row rule); the change-log scenario AC-S9A-26 is changed through a MODIFIED block; nothing else is contradicted. The remaining specs of the touched modules are checked by the proposal verifier before any code.

## What Changes

- Nine list routes take OPTIONAL `limit` (1 to 100) and `offset` (0 or more) and send `X-Total-Count` on every answer: `GET /applications`, `/queues/referral`, `/queues/approval`, `/queues/booking-failed`, `/queues/compliance`, `/consent-records`, `/collections/queue`, `/rulesets/change-log`, `/dev/booked-loans`. With no parameters the body is exactly what it is today (an array stays an array; the object-bodied lists keep their shape), so every existing API and acceptance suite stays unedited and green. Ordering is stable with an id tiebreak.
- `GET /applications` also takes an OPTIONAL `status` filter. The booking queue pages each of its three status groups on its own with it.
- The BFF proxy forwards `X-Total-Count`.
- The console gets one shared `Pagination` component (`packages/ui`), a pure paging model and a URL-backed paging hook in `lib/shared`, an `apiPage` helper, and paged TanStack Query hooks keyed by page. Default page size 25; sizes 10, 25, 50, 100.
- A walkthrough script creates many applications through the public API so paging can be shown without a seeder.
- Lists that are naturally short or that a screen needs whole stay unpaged (design.md, decision 1): products, applicants, override reasons, approvers, rule-set versions, one case's history, consents and documents, the reports, the reconciliation report.
- No migration (design.md, decision 8).

## Capabilities

### New Capabilities
- `list-pagination`: the optional paging contract on the nine list routes, the `status` filter, the total header, and the console pager and its behaviour.

### Modified Capabilities
- `staff-workspace`: the requirement "Rule-set owners manage versions from one screen" changes in one place: the console change log is shown newest first and a page at a time (scenario AC-S9A-26 reworded, AC-S14A-26 added). The API keeps its oldest-first default (`ruleset-publishing`, AC-S9A-26 there). Every other `staff-workspace` scenario keeps its observable behaviour with 25 rows or fewer ("the whole list shows again" after Clear filters means page 1) (design.md, "Existing tests").

## Impact

- `packages/core`: shared `PageQuery` DTO, the `ApplicationsQuery` extension, `PAGE_*` constants, exported header name.
- `packages/base`: `applications`, `referral`, `booking`, `compliance`, `consents`, `collections`, `rulesets`, `simulators` controllers and services (a `paged()` helper and `@PageTotal` plumbing); no entity or migration change.
- `apps/api`: new acceptance spec `src/acceptance/s14a/`; README untouched unless it lists routes (it points to the per-module READMEs, which gain the parameters).
- `apps/backoffice`: `lib/api.ts` (`apiPage`), `lib/resources.ts`, `lib/queries.ts`, `lib/shared/paging.ts`, `lib/shared/use-paging.ts`, the nine screens, `app/api/bff/[...path]/route.ts` and `server.test.ts` (added cases), `test-support.tsx` (`mockApi` honours paging).
- `packages/ui`: `Pagination` component; `Select` and `inputClass` move here from `apps/backoffice/components/shared/primitives.tsx`, which re-exports them so no caller changes.
- `scripts/walkthrough-applications.mjs` and its test.
- Docs: `docs/acceptance/s14a-list-pagination.md`, `docs/STATUS.md`, `docs/architecture.md`, `docs/PLAN.md`, `docs/ai-evidence.md`, the per-module READMEs that list routes; written last, after merging `origin/develop`. Not touched: `AGENTS.md`, `docs/adr`, `openspec/config.yaml`.
