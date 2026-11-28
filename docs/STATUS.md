# Status

Updated 2026-11-28. Values: Not started / Specified / In progress / In test / Done.
Spec column is filled when an OpenSpec change exists; Tests column when tests exist. Acceptance criteria exist now (docs/acceptance/).

| Slice | Capability | Status | Acceptance | Spec | Tests |
|---|---|---|---|---|---|
| S0 | Monorepo scaffold (api, backoffice, packages) | Done | n/a | [delivery-pipeline](../openspec/specs/delivery-pipeline/spec.md) | [archived change](../openspec/changes/archive/2026-11-28-s0-skeleton/), [waves.md](../openspec/changes/archive/2026-11-28-s0-skeleton/waves.md) |
| S0 | API health endpoint | Done | n/a | [platform-health](../openspec/specs/platform-health/spec.md) | [archived change](../openspec/changes/archive/2026-11-28-s0-skeleton/), [waves.md](../openspec/changes/archive/2026-11-28-s0-skeleton/waves.md) |
| S0 | DB connection, empty migrations | Done | n/a | [platform-health](../openspec/specs/platform-health/spec.md) | [archived change](../openspec/changes/archive/2026-11-28-s0-skeleton/), [waves.md](../openspec/changes/archive/2026-11-28-s0-skeleton/waves.md) |
| S0 | Backoffice shell and shared tokens | Done | n/a | [backoffice-shell](../openspec/specs/backoffice-shell/spec.md) | [archived change](../openspec/changes/archive/2026-11-28-s0-skeleton/), [waves.md](../openspec/changes/archive/2026-11-28-s0-skeleton/waves.md) |
| S0 | CI (lint/test/build on touched packages) | Done | n/a | [delivery-pipeline](../openspec/specs/delivery-pipeline/spec.md) | [archived change](../openspec/changes/archive/2026-11-28-s0-skeleton/), [waves.md](../openspec/changes/archive/2026-11-28-s0-skeleton/waves.md) |
| S1 | Login, roles, seeded users | In progress | [F1 01-03](acceptance/f1-auto-approve.md) | - | - |
| S1 | Application intake and validation | In progress | F1 04-10 | - | - |
| S1 | Policy knockouts | In progress | F1 11 | - | - |
| S1 | Scorecard, bands, reason codes | In progress | F1 12-14 | - | - |
| S1 | Immutable versioned decision record | In progress | F1 15-17 | - | - |
| S1 | Simulated bureau adapter | In progress | F1 12; F2 01 | - | - |
| S1 | Offer acceptance (simulated) | In progress | F1 18 | - | - |
| S1 | Booking maker-checker | In progress | F1 19-21 | - | - |
| S1 | Simulated core: account, exact schedule, disbursement | In progress | F1 22-25 | - | - |
| S1 | Idempotent booking | In progress | F1 26-27 | - | - |
| S1 | Case history | In progress | F1 28 | - | - |
| S1 | Backoffice UI for F1 (status, confirmations, errors) | In progress | F1 29-30 | - | - |
| S2 | Referral routing and queues | Specified | [F2 01-05](acceptance/f2-referral.md) | - | - |
| S2 | Case review view | Specified | F2 06-07 | - | - |
| S2 | Recommendation and override reason | Specified | F2 08-11 | - | - |
| S2 | Authority limits, escalation | Specified | F2 12-14 | - | - |
| S2 | Approval maker-checker | Specified | F2 15-17 | - | - |
| S2 | Counter-offer through booking | Specified | F2 18-21 | - | - |
| S3 | Bureau outage routes to referral | Specified | [S3 01-09](acceptance/s3-hardening.md) | - | - |
| S3 | Safe retry of failed booking | Specified | S3 10-15 | - | - |
| S3 | F6 Ramon sanctions decline | Specified | S3 16-20 | - | - |
| S3 | Remaining invalid-input and role tests | Specified | S3 21-29 | - | - |
| S3 | Conformance, timing, responsive UI | Specified | S3 30-33 | - | - |
| S4 | Design notes (4-6 pages) | Not started | - | - | - |
| S4 | AI evidence log | Not started | - | - | - |
| S4 | e2e Playwright F1, F2 (if time) | Not started | - | - | - |
| Held | Video walkthrough | Not started | - | - | - |
| Held | Deployment to dev environment | Not started | - | - | - |

## Priority counts
Must = required by the Mechanics doc; Should = cut first if time runs short.

| File | Must | Should | Total |
|---|---|---|---|
| f1-auto-approve.md | 24 | 8 | 32 |
| f2-referral.md | 16 | 8 | 24 |
| s3-hardening.md | 11 | 22 | 33 |
| Total | 51 | 38 | 89 |
