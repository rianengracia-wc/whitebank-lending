## Context

Observed in the repo: feature modules live in `packages/base/src/<module>/` (module, controller, service, entities in `entities.ts`) and are wired in `apps/api/src/app.module.ts`. External systems sit behind ports in `packages/contracts/src/index.ts` with simulated adapters in `packages/base/src/simulators/`; a port call goes through `IntegrationService.call` (timeout, bounded retry, `PortUnavailableError`). Case visibility is `ApplicationsService.canSee(user, app)`; roles and actions are in `packages/core/src/shared/roles.ts`; append-only tables use the `forbid_change()` trigger (`1764000000000_initial_schema.ts`). The seed inserts with ON CONFLICT DO NOTHING. The staff proxy (`apps/backoffice/app/api/bff/[...path]/route.ts`) has an allow-list and forwards the request body as text. The API's `GET /dev/simulators` returns the state of exactly three switches, and `apps/api/src/openapi.spec.ts` asserts the exact route list.

## Goals / Non-Goals

**Goals:** the four requirements (LND-PC-004, LND-DOC-001, LND-DOC-003, LND-DOC-006) built completely: rules, guards, history entries, the Documents panel and a test per criterion (AC-S5A-01 to 24); F1, F2 and S3 untouched.
**Non-Goals (whole requirements, listed in the acceptance file):** LND-DOC-002, 004, 005, 007; LND-PC-005 and PC-006 configuration editing and maker-checker; LND-WF-007 and LND-INT-010; LND-BKG-001 gating. Also no new app, no borrower login, and no edits to AGENTS.md, docs/adr, openspec/config.yaml or agent files.

## Decisions

1. **One new module `documents` in `packages/base`.** Four routes under `applications/:id/documents`. It reads case visibility through `ApplicationsService.canSee` (so ADR-003 R1 and the visibility rules are reused, not copied) and never touches application status, decisions or history.
2. **Two ports in `packages/contracts`.** `VirusScanPort.scan(content): Promise<VirusScanResult>` (`verdict: 'clean' | 'infected'`, `simulated: true`) and `DocumentStoragePort.put/get` taking the caller's unit of work as an opaque `context`, like the core port, so the bytes commit with the version row. `PortName` gains `virus_scan`. Storage is internal, so it is called directly in the transaction; the scan is external-shaped, so it goes through `IntegrationService.call`, outside the transaction (a port failure must not abort a database transaction).
3. **Simulated scanner follows ADR-002.** The adapter is deterministic (the standard EICAR test string is infected, anything else clean) and reads a fourth switch `virus_scan` (modes off, outage, timeout, malformed) added to `SIMULATOR_NAMES` and `MODES_FOR`, changed only through the existing dev-only `PUT /dev/simulators/virus_scan` (R3, R5). I first assumed a fourth switch would break the unedited S3 suites; reading them shows they index one switch by name (`state.bureau`, `core`) and never assert the full key set, so it does not. A malformed reply is caught by the reply check and ends as the same 503. The existing dev and switch tests are run to prove it.
4. **Storage in Postgres.** Table `document_blobs(storage_key pk, content bytea, size, sha256)`, append-only. Key is `tenant/applicationId/<uuid>`; the file name is never part of it. Local disk was rejected: it needs a path outside the database, a cleanup story, and breaks the test database's transactional isolation.
5. **Immutability by schema.** `document_versions` and `document_reviews` and `case_document_requirements` and `document_blobs` all get the `forbid_change()` trigger; there is no update or delete code. Current status is derived: the latest review of the latest version, else Received, else Missing. A new version therefore resets the row without touching an old row.
6. **Concurrent uploads.** The upload transaction locks the application row (`pessimistic_write`), reads the max version for the type and inserts max+1; `UNIQUE(application_id, document_type, version)` is the backstop. Test: two parallel uploads end as versions 1 and 2.
7. **Checklist as data, pinned by application creation time.** `document_checklists(product_id, version, items jsonb)`, seeded `v1` for the Personal loan: `{code, label, documentType, condition}` with condition `always`, `amount_above` (decimal string, compared with the existing decimal money helper, never a float) or `employment_years_below` (read from `inputs.customer.employmentYears` of the case's immutable decision record, so no port call; no record means the row is included). Seeded `v1`: valid ID, proof of income, bank statement (amount above 150,000.00), employment certificate (under 1 year). The PRD's "self-employed" example needs a field the application lacks, so amount and employment years are the conditions built. Requirements are resolved by an idempotent get-or-create into `case_document_requirements` (unique per application and code, ON CONFLICT DO NOTHING) the first time a case's documents are read or written, using the requested amount. The version used is the latest `document_checklists` version created at or before the application's `created_at` (the earliest when none), so a case first opened after a later version exists still gets the version in force at creation, as the project's own pinning does for rule sets, without editing the F1/F2 intake path. The resolved rows are stored on first touch only so the case does not change when it is read again. Trade-off: a `GET` can write once; accepted and recorded (A-number).
8. **Upload as JSON, not multipart.** Body `{documentType, fileName, contentBase64}`. The staff proxy forwards text (`request.text()`), so multipart bytes would be corrupted; download likewise returns `{contentBase64, sha256, mediaType, fileName}`. Cost: 4/3 size overhead and a larger JSON body limit. `configureApp` sets the JSON parser limit to 8 MB for the API; this applies to every route (the limit is global in Express), mitigated because every route except sign-in and health needs a token and the body is parsed before guards only up to that cap. Alternative rejected: multipart plus a binary-safe proxy, which edits the proxy for every route.
9. **Format by signature.** A pure function `sniff(bytes)` accepts `%PDF-`, JPEG `FF D8 FF`, PNG `89 50 4E 47 0D 0A 1A 0A`; the media type stored is the sniffed one, not the declared one. 5 MiB cap is on decoded bytes (exactly 5 MiB accepted).
10. **Roles.** New actions `view_documents` (officer, approver, loan ops, supervisor), `upload_document` and `review_document` (loan officer only). Both route guards (`@Roles`) and the service re-check visibility. No maker-checker on review (assumption). Uploads and reviews on Declined or Booked cases are 409.
11. **History entries.** Each upload, each scan-refused upload, each Verified and each Rejected appends one `case_history` entry through `HistoryService.append` with `fromStatus = toStatus = current status` (labelled simulated, ADR-002 R4). This changes two existing case-history requirements, so the delta MODIFIES both: "Every state change appends a history entry" (adds the document entries) and "History is written with its state change" (an entry for a successful action commits with it; an upload that did not complete has nothing else to commit with, so its entry is written alone). F1/F2/S3 flows never write a document entry, so their history assertions are unaffected. Entries hold type, version and reason, never a file name or content; the scan-refused entry is labelled simulated; it and the scan-unreachable entry are written in their own small transaction after the failure, so a failed upload still leaves its trace. The existing history redaction for escalated cases applies unchanged.
11a. **Retention as seeded config.** Table `document_retention_rules(tenant, document_type, years)` seeded (5 years for valid ID, proof of income, bank statement and employment certificate; 3 for other; synthetic values). `retain_until` is computed at upload and stored on the version row. There is no purge code at all, so the rule can only keep, never delete; a purge job honouring `retain_until` belongs to the S10 retention configuration, not to this slice's requirements.
11b. **Additional documents.** The documents view returns one group per required row plus an Additional documents group (type other, and any type the case does not require); review, download, retention and history work the same for both, and only required rows count in the summary.
13. **Hook for OCR (S5b).** After a version and its history entry commit, the service calls every handler registered under a `DOCUMENT_STORED_HOOK` registry (a `DocumentStoredHooks` provider with `register(handler)`, empty by default) with `{applicationId, versionId, documentType, mediaType, storageKey}`, never the bytes or the file name. A handler that throws is logged without content and does not undo or fail the upload. S5b registers its OCR handler there and adds its own OCR port in `packages/contracts`; nothing OCR-shaped is built here.
12. **Screen.** `components/documents-panel.tsx` mounted in `case-view.tsx` as a closed disclosure that fetches only when opened (existing UI tests that mock the case endpoints do not see a new request). Pure helpers in `lib/documents-model.ts`; calls in `lib/resources.ts` and `lib/queries.ts`; four entries in the proxy allow-list. Load the `web-conventions` skill before touching `apps/backoffice`.

## Scope decisions (decided by the product owner)

LND-DOC-001 and LND-PC-004 stay in scope as **Partial**, each with one named cut: upload from borrower apps (needs a borrower app and login) and checklist configuration (needs the admin console and maker-checker). Both are labelled Partial in ROADMAP.md and listed in docs/deferrals.md.

## Migration range

`1764005000000_case_documents.ts` (this slice's range in openspec/slices.json is 1764005000000-1764005999999).

## Shared files

roles.ts, entities.ts, seed-data.ts, app.module.ts, case-view.tsx, openapi.spec.ts, simulators.ts, STATUS.md and ROADMAP.md are shared with parallel slices: rebase on develop before the PR and edit only this slice's rows and entries.

## Stored values the tests rely on

History `action`: `document_uploaded`, `document_upload_refused`, `document_upload_failed`, `document_verified`, `document_rejected`; `note`: `{documentType, version, reason?}` (the type as its code, for example `valid_id`); `simulated: true`; status before and after equal. 422 field names: `documentType`, `fileName`, `contentBase64` (signature, base64, empty and size problems), `reason` (rejection reason); the infected-file 422 and the scan-unavailable 503 say "simulated virus scan". The history panel words for these actions are added in `lib/history-model.ts` (main session).

## Existing tests affected

- `apps/api/src/dev/dev.spec.ts`, `packages/base/src/simulators/switches.spec.ts` and the S3 simulators-roles suite: read; they index one switch by name, so the fourth switch needs no edit; they are run to prove it (a test that does assert the key set is MODIFIED and listed in the PR).
- Existing case-history tests: unchanged; the two MODIFIED requirements only add document entries.

- `apps/api/src/openapi.spec.ts`: the exact route list gains four routes (MODIFIED, listed by AC-S5A-03).
- `apps/backoffice/server.test.ts`: it enumerates the proxy allow-list (route arrays and 404 checks on unlisted paths), so it is MODIFIED to list the four new routes.
- `apps/api/src/test-utils.ts`: `setSwitch` is typed to three names and `resetSwitches` loops over three; both are widened to `virus_scan` so a stuck scan outage cannot leak across suites (a shared helper, not an F1/F2/S3 acceptance spec).
- `packages/base/src/schema.spec.ts` and `seed.guard.spec.ts`: checked for table, seed or history-action assertions; if they assert them they are updated for the new tables and the checklist row.
- No F1, F2 or S3 acceptance spec is edited (AC-S5A-21); the whole suite is run to prove it.

## Assumptions (to record in docs/assumptions.md as the next A-numbers)

Checklist is seeded and has no editor; amount threshold PHP 150,000.00 equals the maximum auto-approval amount and uses the requested amount; the employment condition reads the stored decision inputs; retention years are synthetic; allowed formats PDF, JPEG, PNG, 5 MiB; officer-only upload and review, no maker-checker on review; the scan is simulated and content-driven; infected uploads and scan outages store nothing but are recorded in case history; documents do not gate decision or booking (LND-BKG-001 deferred).

## Risks / Trade-offs

- [Global 8 MB JSON limit] → only after a token check for most routes; stated in the PR; a streaming upload route is the upgrade.
- [A GET that writes the resolved checklist once] → idempotent and unique-constrained; the version is chosen by application creation time, so no hook in F1/F2 intake is needed.
- [Bytes in Postgres] → fine for 5 MiB staff files; the port lets an object store replace it.
- [Briefing material] → the PRD and Mechanics under `C:/Users/User/Desktop/work/whitecloak/project-challenge/references` were read for the DOC, PC and WF rows and for the "simulate everything" rule; the Workflow Port Kit was not read in depth.

## Open questions (for the proposal verifier and the product owner)


## Worth adding later

The deferred requirements named above, a streaming upload route, and a retention purge job with the S10 retention configuration.
