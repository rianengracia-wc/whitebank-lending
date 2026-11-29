## Why

The case view has no documents (ROADMAP marks LND-WF-006 Partial: "no documents. Rest: S5"). Staff cannot say which documents a case needs, receive one, check it, or keep an earlier copy. The product owner counts S5+ as MVP, so this slice builds four requirements completely (LND-PC-004, LND-DOC-001, LND-DOC-003, LND-DOC-006) for staff, backend rules first and one screen. Other document requirements are deferred whole, not half-built.

## What Changes

- A per-product document checklist with conditions, seeded and versioned: valid ID and proof of income always; bank statement when the requested amount is above PHP 150,000.00; employment certificate when the stored decision inputs show under 1 year of employment. Maria (PHP 150,000.00, 5 years) needs two documents, Joel (PHP 200,000.00) three or more. A case uses the checklist version in force when it was created (LND-PC-004).
- Upload by the loan officer with a document type, a format check on the file's content (PDF, JPEG, PNG), a size cap of 5 MiB and a SIMULATED virus scan, all before anything is stored (LND-DOC-001).
- Checklist tracking on the case: Missing, Received, Verified, Rejected with a reason (at least 10 characters). A review belongs to one version; a new version resets the row to Received (LND-DOC-003).
- Versioned, immutable storage behind a port: a new upload of the same type is version n+1, an earlier version is never changed or removed, the database refuses UPDATE and DELETE, and any version can be downloaded byte for byte (LND-DOC-006).
- A retention rule per document type, seeded; every version records `retain_until` and the screen shows it; nothing removes a version (LND-DOC-006).
- Case-history entries for each upload, each upload refused by the simulated scan, and each verify and reject, with the status unchanged (LND-WF-011).
- Two ports in `packages/contracts`: `VirusScanPort` (simulated adapter, labelled `simulated: true`) and `DocumentStoragePort` (database adapter, bytes in Postgres).
- A "Documents" panel on the staff case view (apps/backoffice) with checklist, upload, versions, verify and reject. No new app, no borrower login.
- Four new API routes and one migration (`1764005000000_case_documents.ts`, this slice's range). No change to F1, F2 or S3 behaviour: no application status change and no history entry in their flows; their acceptance suites run unedited.

Scope decision (product owner): LND-DOC-001 and LND-PC-004 stay in scope and are labelled Partial, each with one named cut: upload from borrower apps and checklist configuration (both need pieces outside the MVP). Deferred whole (see the acceptance file): LND-DOC-002 OCR, LND-DOC-004, 005, 007, LND-PC-005 and PC-006 configuration editing and its maker-checker, LND-WF-007 and LND-INT-010 borrower and partner channels, LND-BKG-001 booking gate. Upload and download use JSON base64 because the staff proxy forwards text.

PRD: LND-PC-004, LND-DOC-001, LND-DOC-003, LND-DOC-006, LND-WF-006 (documents on the case view). No ticket key (AGENTS.md says none in this project). Acceptance: docs/acceptance/s5a-case-documents.md (AC-S5A-01 to 25).

## Capabilities

### New Capabilities
- `case-documents`: the checklist, upload validation and simulated scan, versioned immutable storage, review tracking and the role rules for them.

### Modified Capabilities
- `case-history`: MODIFIED two requirements to allow document-action entries (status unchanged) and the alone-written entry for an upload that did not complete.
- `external-ports`: ADDED a requirement for the virus-scan and document-storage ports (the existing requirements are unchanged).
- `staff-workspace`: ADDED a requirement for the Documents panel on the case view (the existing requirements are unchanged).

## Impact

- `docs/ROADMAP.md` and `docs/deferrals.md`: LND-DOC-001 and LND-PC-004 as Partial with the two cuts (own rows only, after rebasing on develop).
- `packages/contracts/src/index.ts` and `errors.ts` (two ports, a `virus_scan` port name); `packages/core/src/shared/simulators.ts` (a fourth `virus_scan` switch, ADR-002 R3); `packages/core/src/shared` (roles actions, DTOs); `packages/base/src/documents/` (new module), `entities.ts`, `migrations/1764005000000_case_documents.ts`, `seed-data.ts` and `seed.ts` (one checklist row), `simulators/` (simulated scanner), `index.ts`; `apps/api/src/app.module.ts` (module wiring, JSON body limit); `apps/backoffice` (panel, model, resources, queries, proxy allow-list, case view mount).
- Existing tests MODIFIED, not rewritten: `apps/api/src/openapi.spec.ts` (exact route list gains four routes), `packages/core/src/shared/roles.spec.ts` only if it asserts the action list (it does not today), the backoffice proxy allow-list test in `apps/backoffice/server.test.ts` if it lists routes. No F1, F2 or S3 acceptance spec is edited.
- Docs in the same PR: `docs/assumptions.md` (new A-numbers), `docs/STATUS.md`, `docs/ROADMAP.md` rows for LND-PC-004, DOC-001, 003 and 006, `docs/architecture.md` (documents module and ports).
- Existing databases: the migration runs; the checklist row is added by re-running the seed (it inserts with ON CONFLICT DO NOTHING). Open cases take the checklist version in force when they were created.
