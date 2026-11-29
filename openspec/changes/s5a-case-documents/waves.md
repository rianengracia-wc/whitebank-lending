# Waves: s5a-case-documents

Status: approved
Preset: full (the change touches permissions, immutable storage and a new simulated port, so the `rules-auditor` review runs).
Branch: `feat/s5a-case-documents` (one branch and one PR for the slice; rebase on develop right before the PR; no push by agents).
Design gate: met (`PRODUCT.md` and `DESIGN.md` exist). The Documents panel is shaped in 5.0 (added by this plan, not in tasks.md) before wave 3.
Pre-flight: change folder complete (proposal, design, tasks, four spec deltas, acceptance file); `proposal-verifier` ESCALATE with the two scope clauses decided by the product owner (Partial); the previous slice (S3) is Done in `docs/STATUS.md`.
Deadline: feature cutoff Monday 30 Nov 6 PM; whatever is not merged then is dropped. S5b (OCR) starts after this merges.
Shared-file owner: the main session: migration `1764005000000_case_documents.ts` (own range only), `entities.ts`, `seed-data.ts` and `seed.ts`, `app.module.ts` (wiring and the 8 MB JSON limit), `package.json` and the lockfile, `packages/contracts/src/*`, `packages/core/src/shared/*` (roles, DTOs, `simulators.ts`), `apps/api/src/test-utils.ts`, `apps/api/src/openapi.spec.ts`, the proxy allow-list and `server.test.ts`, `lib/resources.ts` and `lib/queries.ts` signatures, the `case-view.tsx` mount, and the docs (`STATUS.md`, `ROADMAP.md`, `assumptions.md`, `architecture.md`, `ai-evidence.md`). A parallel agent reports the change it needs instead of editing these.
Agent cap: 3 at a time. Every agent starts by checking that its worktree contains the feature branch's latest commit, reads `PRODUCT.md`, `DESIGN.md`, the change's specs and design and the acceptance file, and loads `nestjs-conventions` or `web-conventions`. One throwaway test database per agent (`whitebank_test_<letter>`); DB-backed suites run one at a time in the main session gates.

## Wave table

| Wave | Sections (tasks) | Mode | Owner | AC ids | Priority |
|---|---|---|---|---|---|
| 1 | Contracts freeze: 1.1, 1.2, 2.1, 2.2, module skeleton and wiring, 4.12a test helper | Serial | Main session | none directly; unblocks all | Must |
| 2 | A: 1.3 pure rules, 3.1 simulated scanner (with the `virus_scan` switch), database storage adapter, port conformance test (4.5 adapter part) | Parallel | Agent A | AC-S5A-05, 06, 07, 09, 11 (unit level), 23 (retention maths) | Must (07 Should) |
| 2 | C: 5.1 `lib/documents-model.ts` and its unit tests (pure functions only) | Parallel | Agent C | AC-S5A-22 (model) | Should |
| 2 | T: 4.1 to 4.12 acceptance tests from the acceptance file and the frozen routes (folder `apps/api/src/acceptance/s5a`), held unmerged until wave 3 lands | Parallel | `test-engineer` | AC-S5A-01, 03, 04, 05, 06, 08, 09, 10, 11, 13, 14, 15, 16, 18, 20, 21, 23, 24, 25 (Must); 02, 07, 12, 17, 19 (Should) | Must (Should as listed) |
| 2 | 5.0 Shape the Documents panel (`/impeccable shape`, with the user) | Serial, alongside | Main session | AC-S5A-22 | Should |
| 3 | B: 3.2 `DocumentsService` and controller, 3.2a hook, 3.3 validation, 4.11c hook test, unit tests | Parallel | Agent B (after wave 1 and agent A merged) | AC-S5A-01 to 21, 23, 24, 25 | Must (02, 07, 12, 17, 19 Should) |
| 3 | D: 5.2 `documents-panel.tsx`, 5.3 UI tests at two widths | Parallel | Agent D (after wave 1, 5.0 and agent C) | AC-S5A-22, 25 (UI) | Should |
| 4 | Integration: merge, 4.12 route list and `server.test.ts`, run the held acceptance tests, 4.13 full api, base and backoffice suites with F1, F2 and S3 unedited, lint, typecheck | Serial | Main session | all; AC-S5A-21 | Must |
| 5 | Reviews and delivery: `rules-auditor`, `/spec-review`, real-API walkthrough (upload, scan refusal, verify, reject, new version, download, history), `/impeccable critique` and the layout check at 375 and 1280 px, `/code-review`, docs 6.1 and 6.2, rebase on develop, archive, PR draft (no push) | Serial | Main session | all | Must |

Wave 2 holds three agents (A, C, T) with disjoint folders while the main session shapes the screen. Wave 3 holds two agents (B, D). If time is short, order of loss is: the real-API polish, then 5.x critique items. A Should criterion is not dropped silently: if one cannot finish, the main session decides to finish it or to move its whole requirement to `docs/deferrals.md` (completeness rule).

## Sections: folders, dependencies, tests

- **Contracts freeze (main).** Folders: `packages/contracts` (the two ports, `PortName` `virus_scan`), `packages/core/src/shared` (document DTOs, actions `view_documents`, `upload_document`, `review_document`, the fourth `virus_scan` switch in `simulators.ts`), `packages/base` (entities, migration, seed rows, an empty `documents` module with the route signatures and the `DOCUMENT_STORED_HOOK` token, exported from `index.ts`), `apps/api` (module wiring, JSON limit, `test-utils.ts`, route list skeleton), backoffice proxy allow-list and `server.test.ts` entries, `lib/resources.ts` and `lib/queries.ts` signatures. Commit before wave 2.
- **A: rules, scanner, storage.** Folders: `packages/base/src/documents/rules`, `packages/base/src/documents/storage`, `packages/base/src/simulators/virus-scan*` only. After: freeze. Delivers `sniff`, size cap, `resolveChecklist`, `rowStatus`, `retainUntil`, the simulated scanner reading the `virus_scan` switch, and the database storage adapter. Reports any change it needs to `switches.ts` or the simulators module (shared, main session).
- **C: UI model.** Folders: `apps/backoffice/lib/documents-model.ts` and its test only. After: freeze (DTOs). Pure functions: status words, size text, row actions per role, base64 helpers.
- **T: acceptance tests.** Folder: `apps/api/src/acceptance/s5a` only (`test-engineer`; edits test files only). After: freeze. Works from the acceptance file and the frozen routes, never from the implementation. Exact stored values they assert are named in the specs (statuses Missing, Received, Verified, Rejected; HTTP 422, 503, 409, 403; `simulated: true`; `retain_until` 5 and 3 years; checklist versions v1 and v2). They fail until wave 3 lands and are merged after it.
- **B: service and controller.** Folders: `packages/base/src/documents` except `rules` and `storage`. After: freeze and A. Visibility via `ApplicationsService.canSee`, creation-time checklist version, scan through `IntegrationService.call` before the transaction, version insert under a row lock, review, content read, history entries (alone for refused or unreachable scans), the hook. Reports changes needed in shared files (for example a history helper) instead of editing them.
- **D: Documents panel.** Folders: `apps/backoffice/components/documents-panel.tsx` and its test only. After: freeze, 5.0 and C. Calls the four routes through `lib/queries.ts`; the disclosure loads only when opened. The main session mounts it in `case-view.tsx`.
- **Integration and delivery (main).** Merge in order A, C, B, D, then T; route list exactness; F1, F2 and S3 acceptance suites run unedited; the existing dev, switches and S3 simulator suites; docs.

## Conflicts resolved in the plan

- `case-view.tsx`, `roles.ts`, `entities.ts`, `seed-data.ts`, `app.module.ts`, `openapi.spec.ts` and the roadmap and status docs are shared with the other slices running in parallel: the main session edits them once, in wave 1 and wave 4, and rebases on develop before the PR, touching only this slice's rows.
- Agent B and agent A share the `documents` folder: A owns `rules` and `storage`, B owns the rest, and B starts after A merges.
- The history entries need `HistoryService.append`, which is shared; B uses it as is and reports any change to it.
