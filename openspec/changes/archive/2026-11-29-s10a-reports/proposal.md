## Why

The loan ops supervisor can see cases one at a time but has no view of how the pipeline performs: how many applications reach each stage, how long referrals wait, why applications decline or refer. The PRD lists these as P1 reports (LND-RPT-001 to 003), and the data already exists (applications, decision records, case history). Separately, LND-CMP-006 asks that related-party and insider applicants are always referred; the S2 referral flow can carry that with one more trigger. This is a small cut of S10 (`docs/ROADMAP.md`), built as MVP scope (post-MVP slices count as MVP).

Ticket: none (this project uses no ticket keys). Requirements: LND-RPT-001, LND-RPT-002, LND-RPT-003, LND-CMP-006 (LND-DEC-006, LND-DEC-007, LND-WF-003, LND-CMP-005, LND-CMP-011 are touched). Acceptance criteria: `docs/acceptance/s10a-reports.md` (AC-RPT-01 to 11, AC-CMP-01 to 06; Must: RPT-01, 02, 04 to 09; CMP-01 to 04, 06).

## What Changes

- **Three read-only reports** under `GET /reports/*`, for the loan ops supervisor only: origination funnel by product (submitted, referred, approved, declined, booked), turnaround per stage and per user with SLA compliance for the referral stage, and decision mix with reason-code counts and overrides. Optional `from` and `to` dates.
- **One Reports screen** in the staff console for the supervisor, with the three reports and a date range.
- **Related-party referral.** The simulated KYC/AML result may carry `relatedParty`; when true, no knockout fails and the score is not under the decline threshold, the application is Referred with the primary trigger `RF_RELATED_PARTY`, ranked after the unavailable codes and before thin file. It is a code-owned system code like the unavailable codes (A42), so no rule-set v3 is seeded and every pinned v1 or v2 application behaves as before. The referral then follows the existing S2 flow unchanged.
- **Sanctions redaction holds.** An escalated sanctions decline counts in the reports as a generic decline, never as KO_SANCTIONS.
- **Cut** (see the acceptance file): by channel, by team, SLA targets for other stages, special approval workflow and insider register, configurable trigger, RPT-004 to 007, exports and charts.
- **No change to** F1, F2 or F6 behavior, the rule-set versions, the money rules, or any existing route. **BREAKING**: none; `KycAmlResult.relatedParty` is optional, the `ROLES` list does not change, and one `Action` (`view_reports`) is added.

## Capabilities

### New Capabilities
- `ops-reports`: the three reports, their numbers, the supervisor-only GET-only access, and the Reports screen (LND-RPT-001 to 003, LND-CMP-011).

### Modified Capabilities
- `credit-decisioning`: the reason-code list gains RF_RELATED_PARTY; a related-party applicant is referred unless a knockout fails or the score declines (AC-CMP-01 to 03).
- `referral-routing`: the trigger priority order gains RF_RELATED_PARTY; the referral is worked in the existing flow (AC-CMP-03, 04).
- `external-ports`: the simulated KYC/AML result may mark a related party, and one test persona does (AC-CMP-01).

## Impact

- `packages/core`: `Action` `view_reports` for the supervisor, `SYSTEM_REASON_CODES.RF_RELATED_PARTY`, report DTOs.
- `packages/contracts`: optional `relatedParty` on `KycAmlResult` and its validator (a non-boolean is malformed).
- `packages/base`: `decide` and the decision inputs carry the flag; a `reports` module (controller, service, no entities and no migration); the simulator persona.
- `apps/api`: wiring only. `apps/backoffice`: `lib/reports-model.ts`, queries, one page, one nav entry.
- Tests: `decide.spec.ts` and `decide.unavailable.spec.ts` (code list), the KYC conformance suite (new optional field), the nav test; the F1, F2 and F6 acceptance suites run unchanged.
- `docs`: `STATUS.md`, `ROADMAP.md` (RPT-001 to 003 and CMP-006 Partial), `assumptions.md`, `architecture.md`. No change to AGENTS.md, `docs/adr`, `openspec/config.yaml` or agents.
