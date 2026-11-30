# Status

Updated 2026-11-29. Values: Not started / Specified / In progress / In test / Done.
Spec column is filled when an OpenSpec change exists; Tests column when tests exist. Acceptance criteria exist now (docs/acceptance/).

| Slice | Capability | Status | Acceptance | Spec | Tests |
|---|---|---|---|---|---|
| S0 | Monorepo scaffold (api, backoffice, packages) | Done | n/a | [delivery-pipeline](../openspec/specs/delivery-pipeline/spec.md) | [archived change](../openspec/changes/archive/2026-11-28-s0-skeleton/), [waves.md](../openspec/changes/archive/2026-11-28-s0-skeleton/waves.md) |
| S0 | API health endpoint | Done | n/a | [platform-health](../openspec/specs/platform-health/spec.md) | [archived change](../openspec/changes/archive/2026-11-28-s0-skeleton/), [waves.md](../openspec/changes/archive/2026-11-28-s0-skeleton/waves.md) |
| S0 | DB connection, empty migrations | Done | n/a | [platform-health](../openspec/specs/platform-health/spec.md) | [archived change](../openspec/changes/archive/2026-11-28-s0-skeleton/), [waves.md](../openspec/changes/archive/2026-11-28-s0-skeleton/waves.md) |
| S0 | Backoffice shell and shared tokens | Done | n/a | [backoffice-shell](../openspec/specs/backoffice-shell/spec.md) | [archived change](../openspec/changes/archive/2026-11-28-s0-skeleton/), [waves.md](../openspec/changes/archive/2026-11-28-s0-skeleton/waves.md) |
| S0 | CI (lint/test/build on touched packages) | Done | n/a | [delivery-pipeline](../openspec/specs/delivery-pipeline/spec.md) | [archived change](../openspec/changes/archive/2026-11-28-s0-skeleton/), [waves.md](../openspec/changes/archive/2026-11-28-s0-skeleton/waves.md) |
| S1 | Login, roles, seeded users | Done | [F1 01-03](acceptance/f1-auto-approve.md) | [s1-f1-maria](../openspec/changes/archive/2026-11-28-s1-f1-maria/) | [waves.md](../openspec/changes/archive/2026-11-28-s1-f1-maria/waves.md) |
| S1 | Application intake and validation | Done | F1 04-10 | [s1-f1-maria](../openspec/changes/archive/2026-11-28-s1-f1-maria/) | [waves.md](../openspec/changes/archive/2026-11-28-s1-f1-maria/waves.md) |
| S1 | Policy knockouts | Done | F1 11 | [s1-f1-maria](../openspec/changes/archive/2026-11-28-s1-f1-maria/) | [waves.md](../openspec/changes/archive/2026-11-28-s1-f1-maria/waves.md) |
| S1 | Scorecard, bands, reason codes | Done | F1 12-14 | [s1-f1-maria](../openspec/changes/archive/2026-11-28-s1-f1-maria/) | [waves.md](../openspec/changes/archive/2026-11-28-s1-f1-maria/waves.md) |
| S1 | Immutable versioned decision record | Done | F1 15-17 | [s1-f1-maria](../openspec/changes/archive/2026-11-28-s1-f1-maria/) | [waves.md](../openspec/changes/archive/2026-11-28-s1-f1-maria/waves.md) |
| S1 | Simulated bureau adapter | Done | F1 12; F2 01 | [s1-f1-maria](../openspec/changes/archive/2026-11-28-s1-f1-maria/) | [waves.md](../openspec/changes/archive/2026-11-28-s1-f1-maria/waves.md) |
| S1 | Offer acceptance (simulated) | Done | F1 18 | [s1-f1-maria](../openspec/changes/archive/2026-11-28-s1-f1-maria/) | [waves.md](../openspec/changes/archive/2026-11-28-s1-f1-maria/waves.md) |
| S1 | Booking maker-checker | Done | F1 19-21 | [s1-f1-maria](../openspec/changes/archive/2026-11-28-s1-f1-maria/) | [waves.md](../openspec/changes/archive/2026-11-28-s1-f1-maria/waves.md) |
| S1 | Simulated core: account, exact schedule, disbursement | Done | F1 22-25 | [s1-f1-maria](../openspec/changes/archive/2026-11-28-s1-f1-maria/) | [waves.md](../openspec/changes/archive/2026-11-28-s1-f1-maria/waves.md) |
| S1 | Idempotent booking | Done | F1 26-27 | [s1-f1-maria](../openspec/changes/archive/2026-11-28-s1-f1-maria/) | [waves.md](../openspec/changes/archive/2026-11-28-s1-f1-maria/waves.md) |
| S1 | Case history | Done | F1 28 | [s1-f1-maria](../openspec/changes/archive/2026-11-28-s1-f1-maria/) | [waves.md](../openspec/changes/archive/2026-11-28-s1-f1-maria/waves.md) |
| S1 | Backoffice UI for F1 (status, confirmations, errors) | Done | F1 29-30 | [s1-f1-maria](../openspec/changes/archive/2026-11-28-s1-f1-maria/) | [waves.md](../openspec/changes/archive/2026-11-28-s1-f1-maria/waves.md) |
| S2 | Referral routing and queues | Done | [F2 01-05](acceptance/f2-referral.md) | [s2-f2-joel](../openspec/changes/archive/2026-11-29-s2-f2-joel/) | [waves.md](../openspec/changes/archive/2026-11-29-s2-f2-joel/waves.md) |
| S2 | Case review view | Done | F2 06-07 | [s2-f2-joel](../openspec/changes/archive/2026-11-29-s2-f2-joel/) | [waves.md](../openspec/changes/archive/2026-11-29-s2-f2-joel/waves.md) |
| S2 | Recommendation and override reason | Done | F2 08-11 | [s2-f2-joel](../openspec/changes/archive/2026-11-29-s2-f2-joel/) | [waves.md](../openspec/changes/archive/2026-11-29-s2-f2-joel/waves.md) |
| S2 | Authority limits, escalation | Done | F2 12-14 | [s2-f2-joel](../openspec/changes/archive/2026-11-29-s2-f2-joel/) | [waves.md](../openspec/changes/archive/2026-11-29-s2-f2-joel/waves.md) |
| S2b | Withdraw and cancel an open case with a reason (loan officer only), terminal statuses, duplicate check freed | Done | [S2B 01-12](acceptance/s2b-withdrawal-expiry.md) | [s2b-withdrawal-expiry](../openspec/changes/archive/2026-11-29-s2b-withdrawal-expiry/) | api acceptance `acceptance/s2b/` |
| S2b | Offer validity, lazy expiry, expired offers cannot be accepted or booked | Done | S2B 13-19 | [s2b-withdrawal-expiry](../openspec/changes/archive/2026-11-29-s2b-withdrawal-expiry/) | api acceptance `acceptance/s2b/` |
| S2b | Withdraw and cancel on the case view, closure reason, offer expiry | Done | S2B 20-22 | [s2b-withdrawal-expiry](../openspec/changes/archive/2026-11-29-s2b-withdrawal-expiry/) | backoffice `closure-screens.test.tsx`; layout check at five widths and a real-API walkthrough in [waves.md](../openspec/changes/archive/2026-11-29-s2b-withdrawal-expiry/waves.md) |
| S3b | Demonstrable escalation: seeded approver with a PHP 100,000 limit, replay terms test | Done | S3B 01-04 | [s3b-escalation-demo](../openspec/changes/archive/2026-11-30-s3b-escalation-demo/) | api acceptance specs (api 486 and base 137 tests pass against Postgres) |
| S2 | Approval maker-checker | Done | F2 15-17 | [s2-f2-joel](../openspec/changes/archive/2026-11-29-s2-f2-joel/) | [waves.md](../openspec/changes/archive/2026-11-29-s2-f2-joel/waves.md) |
| S2 | Counter-offer through booking | Done | F2 18-21 | [s2-f2-joel](../openspec/changes/archive/2026-11-29-s2-f2-joel/) | [waves.md](../openspec/changes/archive/2026-11-29-s2-f2-joel/waves.md) |
| S2 | Tenant branding and localisation (LND-PLT-003) | Done | [PLT 01-09](acceptance/plt-theming.md) | [s2-f2-joel](../openspec/changes/archive/2026-11-29-s2-f2-joel/) | [waves.md](../openspec/changes/archive/2026-11-29-s2-f2-joel/waves.md) |
| S3 | Bureau outage routes to referral | Done | [S3 01-09](acceptance/s3-hardening.md) | [s3-hardening](../openspec/changes/archive/2026-11-29-s3-hardening/) | [waves.md](../openspec/changes/archive/2026-11-29-s3-hardening/waves.md) |
| S3 | Safe retry of failed booking | Done | S3 10-15 | [s3-hardening](../openspec/changes/archive/2026-11-29-s3-hardening/) | [waves.md](../openspec/changes/archive/2026-11-29-s3-hardening/waves.md) |
| S3 | F6 Ramon sanctions decline | Done | S3 16-20 | [s3-hardening](../openspec/changes/archive/2026-11-29-s3-hardening/) | [waves.md](../openspec/changes/archive/2026-11-29-s3-hardening/waves.md) |
| S3 | Remaining invalid-input and role tests | Done | S3 21-29 | [s3-hardening](../openspec/changes/archive/2026-11-29-s3-hardening/) | [waves.md](../openspec/changes/archive/2026-11-29-s3-hardening/waves.md) |
| S3 | Conformance, timing, responsive UI | Done | S3 30-33 | [s3-hardening](../openspec/changes/archive/2026-11-29-s3-hardening/) | [waves.md](../openspec/changes/archive/2026-11-29-s3-hardening/waves.md) |
| S4 | Design notes (4-6 pages) | Done | n/a | [submission-deliverables](../openspec/specs/submission-deliverables/spec.md) | [design-notes.md](submission/design-notes.md), `scripts/check-deliverables.test.mjs` |
| S4 | AI evidence log | Done | n/a | [submission-deliverables](../openspec/specs/submission-deliverables/spec.md) | [ai-evidence.md](submission/ai-evidence.md), `scripts/check-deliverables.test.mjs` |
| S5a | Document checklist per product with conditions (Partial: no configuration) | Done | [S5A 01-03](acceptance/s5a-case-documents.md) | [s5a-case-documents](../openspec/changes/archive/2026-11-29-s5a-case-documents/) | acceptance tests `apps/api/src/acceptance/s5a`, panel tests, waves.md in the [archived change](../openspec/changes/archive/2026-11-29-s5a-case-documents/waves.md) |
| S5a | Upload with validation and simulated virus scan (Partial: staff channel only) | Done | S5A 04-08 | [s5a-case-documents](../openspec/changes/archive/2026-11-29-s5a-case-documents/) | acceptance tests `apps/api/src/acceptance/s5a`, panel tests, waves.md in the [archived change](../openspec/changes/archive/2026-11-29-s5a-case-documents/waves.md) |
| S5a | Checklist tracking: verify, reject, history | Done | S5A 13-17, 24, 25 | [s5a-case-documents](../openspec/changes/archive/2026-11-29-s5a-case-documents/) | acceptance tests `apps/api/src/acceptance/s5a`, panel tests, waves.md in the [archived change](../openspec/changes/archive/2026-11-29-s5a-case-documents/waves.md) |
| S5a | Versioned immutable storage, retention | Done | S5A 09-12, 23 | [s5a-case-documents](../openspec/changes/archive/2026-11-29-s5a-case-documents/) | acceptance tests `apps/api/src/acceptance/s5a`, panel tests, waves.md in the [archived change](../openspec/changes/archive/2026-11-29-s5a-case-documents/waves.md) |
| S5b | Simulated OCR of a proof of income with an income mismatch check (Partial: proof of income only) | Done | [S5B 01-16](acceptance/s5b-ocr-mismatch.md) | [s5b-ocr-mismatch](../openspec/changes/archive/2026-11-29-s5b-ocr-mismatch/) | acceptance tests `apps/api/src/acceptance/s5b`, handler and panel tests |
| S5b | Income mismatch raises RF_INCOME_MISMATCH on the S2 referral flow; flag on the Documents panel, case view and referral queue | Done | S5B 04-06, 09, 10, 17 | [s5b-ocr-mismatch](../openspec/changes/archive/2026-11-29-s5b-ocr-mismatch/) | acceptance tests `apps/api/src/acceptance/s5b`, panel and screen tests |
| S4 | e2e Playwright F1, F2 (if time) | Not started | - | - | - |
| S10a | Origination funnel, turnaround and SLA, decision mix (supervisor, GET only) | Done | [S10a RPT-01 to 10](acceptance/s10a-reports.md) | [s10a-reports](../openspec/changes/archive/2026-11-29-s10a-reports/) | [waves.md](../openspec/changes/archive/2026-11-29-s10a-reports/waves.md) |
| S10a | Reports screen in the staff console | Done | S10a RPT-11 | [s10a-reports](../openspec/changes/archive/2026-11-29-s10a-reports/) | [waves.md](../openspec/changes/archive/2026-11-29-s10a-reports/waves.md) |
| S10b | Versioned, revocable consent management (LND-CMP-001): four types plus terms, texts, view, grant, revoke, re-grant, blocked actions, history, case screen, Compliance consent records | Done | [S10b 01 to 29](acceptance/s10b-consent-management.md) | [s10b-consent-management](../openspec/changes/archive/2026-11-29-s10b-consent-management/) | api acceptance specs in `apps/api/src/acceptance/s10b/`, `packages/base/src/consents/`, backoffice `consent-screens.test.tsx` |
| S8a | Delinquency feed, buckets, collector queue and case (LND-CLX-001), simulated | Done | [S8A 01-08, 23-25, 27](acceptance/s8a-collections-core.md) | [s8a-collections-core](../openspec/changes/archive/2026-11-29-s8a-collections-core/) | api acceptance specs `acceptance/s8a`, base unit tests |
| S8a | Contact log, promise to pay, case history (LND-CLX-004) | Done | S8A 09-13, 25-26 | [s8a-collections-core](../openspec/changes/archive/2026-11-29-s8a-collections-core/) | api acceptance specs `acceptance/s8a` |
| S8a | Contact rules: hours and frequency (LND-CLX-007), Collections role and screens | Done | S8A 14-22 | [s8a-collections-core](../openspec/changes/archive/2026-11-29-s8a-collections-core/) | api acceptance specs, backoffice `collections-screens.test.tsx` |
| S8b | Booked loans in the delinquency feed, ageing, case linked to its application, case history (LND-CLX-001 booked-loan part), simulated | Done | [S8B 01-09, 15, 17-19](acceptance/s8b-booked-loans-collections.md) | [s8b-booked-loans-collections](../openspec/changes/archive/2026-11-29-s8b-booked-loans-collections/) | api acceptance `acceptance/s8b-independent`, base unit, conformance and schema specs |
| S8b | Demo operator marks an installment missed (demo mode only, simulated) and the Demo page and Collections screens show it | Done | S8B 10-14, 16 | [s8b-booked-loans-collections](../openspec/changes/archive/2026-11-29-s8b-booked-loans-collections/) | api acceptance `acceptance/s8b-independent`, backoffice `demo-screens.test.tsx`, `lib/demo-model.test.ts` |
| S10c | Collections performance report (LND-RPT-005): contact, promise-kept and cure rates, recovery, by bucket, supervisor only, GET only, simulated | Done | [S10c RPT5-01 to 11](acceptance/s10c-portfolio-reports.md) | [s10c-portfolio-reports](../openspec/changes/archive/2026-11-30-s10c-portfolio-reports/) | [waves.md](../openspec/changes/archive/2026-11-30-s10c-portfolio-reports/waves.md) |
| S10c | Collections performance section on the Reports screen | Done | S10c RPT5-12 | [s10c-portfolio-reports](../openspec/changes/archive/2026-11-30-s10c-portfolio-reports/) | [waves.md](../openspec/changes/archive/2026-11-30-s10c-portfolio-reports/waves.md) |
| S10a | Related-party referral trigger (RF_RELATED_PARTY) | Done | S10a CMP-01 to 06 | [s10a-reports](../openspec/changes/archive/2026-11-29-s10a-reports/) | [waves.md](../openspec/changes/archive/2026-11-29-s10a-reports/waves.md) |
| S9b | Decision test harness: a rule-set version run over stored decision inputs, compared with the stored decisions and the live version, on the review screen, logged (LND-DEC-004) | Done | [S9b 01-10](acceptance/s9b-decision-test-harness.md) | [s9b-decision-test-harness](../openspec/changes/archive/2026-11-29-s9b-decision-test-harness/) | API: `apps/api/src/acceptance/s9b/`; core `testrun.spec.ts`; console: `rulesets-test-run-screens.test.tsx`, `lib/ruleset-test-model.test.ts` |
| S9a | Rule-set versions: draft, review, publish, rollback under maker-checker with effective dates, change log and approver limits on the screen (LND-DEC-003; LND-PC-005 deferred whole) | In test | [S9a 01-33](acceptance/s9a-ruleset-publish.md) | [s9a-ruleset-publish](../openspec/changes/archive/2026-11-29-s9a-ruleset-publish/), [s9a-effective-dates](../openspec/changes/archive/2026-11-29-s9a-effective-dates/), [s9a-fixes](../openspec/changes/archive/2026-11-29-s9a-fixes/) | API: `apps/api/src/acceptance/s9a/`; core and base unit tests; console: `rulesets-screens.test.tsx`, `lib/ruleset-model.test.ts` |
| S4b | Deployment to the dev environment (Vercel console, Render API and PostgreSQL), runbook, smoke test, tracked seeders | In test: configured as code and tested locally; not yet deployed or verified on Render and Vercel | n/a | [s4b-deployment](../openspec/changes/archive/2026-11-29-s4b-deployment/), [runbook](deployment.md) | [seed.spec.ts](../packages/base/src/seed.spec.ts), [smoke.test.mjs](../scripts/smoke.test.mjs), [check-deploy-config.test.mjs](../scripts/check-deploy-config.test.mjs) |
| Held | Video walkthrough | Not started | - | - | - |

## Priority counts
Must = required by the Mechanics doc; Should = cut first if time runs short.

| File | Must | Should | Total |
|---|---|---|---|
| f1-auto-approve.md | 24 | 8 | 32 |
| f2-referral.md | 16 | 8 | 24 |
| s3-hardening.md | 11 | 22 | 33 |
| plt-theming.md | 6 | 3 | 9 |
| s10a-reports.md | 13 | 4 | 17 |
| s9a-ruleset-publish.md | 23 | 10 | 33 |
| s5a-case-documents.md | 19 | 6 | 25 |
| s8a-collections-core.md | 18 | 9 | 27 |
| s8b-booked-loans-collections.md | 15 | 4 | 19 |
| Total | 145 | 69 | 214 |
