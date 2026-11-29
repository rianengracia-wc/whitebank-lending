# Tasks

Conventions. Scenario names in `specs/` carry the AC id they serve; a test task covers every scenario of the listed AC ids, with the test named by that id. Acceptance file: `docs/acceptance/s10a-reports.md`.

Shared files, owned by the main session only: root config, `pnpm-lock.yaml`, `apps/api/src/app.module.ts`, `docs/STATUS.md`. No migration is needed. Do not edit AGENTS.md, `docs/adr`, `openspec/config.yaml` or agent files.

Parallel plan (for `/plan-change`): group 1 serial (main) -> group 2 in parallel: 2 related party (A), 3 reports API (B), then 4 backoffice (C, after 3.1 fixes the DTOs) -> 5 docs and checks (main).

## 1. Contracts freeze

Owner: main session, serial. Folders: `packages/core`, `packages/contracts`, `apps/api` (wiring).

- [ ] 1.1 `packages/contracts`: optional `relatedParty?: boolean` on `KycAmlResult`; `parseKycAmlResult` accepts absent or boolean and throws `PortMalformedError` for anything else.
- [ ] 1.2 `packages/core/src/shared`: `SYSTEM_REASON_CODES.RF_RELATED_PARTY` (staff text; borrower text with no relationship, no rule); action `view_reports` for `loan_ops_supervisor` only in `ROLE_ACTIONS`; report DTOs (`FunnelReportDto`, `TurnaroundReportDto`, `DecisionMixReportDto`, one `ReportRangeQuery` with optional ISO `from` and `to`); `DecisionInputs.kyc` carries `relatedParty`.
- [ ] 1.2a Confirm the existing tests that enumerate `ROLE_ACTIONS` or the system codes still describe the new entries (`roles.spec.ts`); update only what lists them.
- [ ] 1.3 Wire an empty `ReportsModule` in `apps/api/src/app.module.ts` and add the route names to the API route list that the closed-by-default test reads.

- [ ] 1.4 Main session, shared files: the backoffice proxy allow-list entries for the three `GET /reports/*` routes, and the matching entries in `apps/backoffice/lib/resources.ts` and `lib/queries.ts` (the section 4 agent only consumes them).

## 2. Related-party referral (AC-CMP-01 to 04, 06)

Folder: `packages/base` (decisioning, simulators, test-support). Depends on 1.1 and 1.2.

- [ ] 2.1 `decide`: after the knockouts and with a score at or above the refer threshold, add `RF_RELATED_PARTY` ahead of the policy triggers when `inputs.kyc?.relatedParty` is true; the outcome is Referred; a decline band or a knockout still declines. Leave the rule-set branches and the unavailable branches as they are.
- [ ] 2.2 Decision inputs: `toDecisionInputs` and the replay path carry `relatedParty` (default false) so the stored record replays.
- [ ] 2.3 Simulator: add one related-party test persona (clean KYC, `relatedParty: true`, a score of 742 in the approve band) and its sim-customer seed rows, following the Joel pattern. Maria, Joel and Ramon are not edited.
- [ ] 2.4 Tests: unit in `decide.spec.ts` for AC-CMP-01 (approve band refers), AC-CMP-02 (knockout and low score decline), AC-CMP-03 (order: RF_RELATED_PARTY before RF_THIN_FILE); a validator test for the malformed flag and the persona conformance entry (AC-CMP-01, 06); API acceptance for AC-CMP-04 (queue visibility, record replay, recommend and approve as any referral); AC-CMP-06 is the unchanged F1, F2 and F6 suites.

## 3. Reports API (AC-RPT-01 to 10, AC-CMP-05)

Folder: `packages/base/src/reports` and `apps/api` tests. Depends on 1.2.

- [ ] 3.1 `ReportsService` and `ReportsController` with `@Roles('loan_ops_supervisor')` and three `@Get` routes (`/reports/funnel`, `/reports/turnaround`, `/reports/decision-mix`), validating `from` and `to` (400 problem for a bad date or `to` before `from`, AC-RPT-02). No write route.
- [ ] 3.2 Funnel (D2): stage counts by product from `case_history` entries, range on the Submitted entry's time; zero counts for an empty range (AC-RPT-01, 03).
- [ ] 3.3 Turnaround (D3): median and maximum in whole seconds per stage and per ending actor with `percentile_cont`; referral SLA share within 24 h and the open-past-target count; no SLA figure on other stages (AC-RPT-04, 05).
- [ ] 3.4 Decision mix (D4): outcomes, reason-code counts, overrides once per application, escalated sanctions declines under one generic code (AC-RPT-06, 07, 08, CMP-05).
- [ ] 3.5 Add a `shortcut:` comment on the on-request aggregates (no read model or index; upgrade at volume).
- [ ] 3.6 Tests: service specs with seeded history rows for AC-RPT-01, 03, 04, 05, 06, 07, 08 and AC-CMP-05, the boundary at 24 h and 24 h + 1 s included; API tests for AC-RPT-02 (invalid), AC-RPT-09 (every other role 403, no token 401) and AC-RPT-10 (POST, PUT, PATCH, DELETE refused, row counts unchanged).

## 4. Staff console (AC-RPT-11)

Folder: `apps/backoffice` (load the `web-conventions` skill first). Depends on 3.1 for the DTOs.

- [ ] 4.0 Shape the Reports screen (`/impeccable shape`, with the user) and write `screens.md` before 4.1: one page, a date range card, one table per report, the three states.
- [ ] 4.1 `lib/reports-model.ts`: pure functions for display (stage labels, durations as hours and minutes, percentages, empty detection) with Vitest tests; no `fetch` in components.
- [ ] 4.2 `lib/queries.ts` and `lib/resources.ts`: the three report queries with the date range.
- [ ] 4.3 One page `app/reports/page.tsx`: date range, a table per report, loading, empty and error states; responsive at phone and desktop widths; BFF route if the other pages use one.
- [ ] 4.4 Navigation: a Reports entry in `lib/nav.ts` for the supervisor only; update `nav.test.ts` (AC-RPT-11, entry by role).
- [ ] 4.5 Tests: screen tests for the three states and for the entry by role, and the layout check at two widths as for the S3 screens (AC-RPT-11).

## 5. Docs and checks

Owner: main session, after 2 to 4.

- [ ] 5.1 `docs/STATUS.md`: S10a rows (reports, related-party referral). `docs/ROADMAP.md`: LND-RPT-001 to 003 and LND-CMP-006, LND-DEC-006 marked Partial with the cuts. `docs/assumptions.md`: A46 to A49 from design.md. `docs/architecture.md`: the reports module and the new action.
- [ ] 5.2 AI evidence lines for the slice in `docs/ai-evidence.md`.
- [ ] 5.3 Run lint, typecheck and tests for the touched packages; confirm the F1, F2 and F6 acceptance suites pass unchanged; run `/spec-review`, a manual run of the three reports as the supervisor, and `/code-review`.
- [ ] 5.4 Do not push or merge; agents never approve.
