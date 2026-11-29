## 1. Contracts and shared types (first, serial)

- [x] 1.1 `packages/contracts/src/index.ts`: add `VirusScanResult` (`verdict: 'clean' | 'infected'`, `simulated: true`), `VirusScanPort`, `StoredObject`, `DocumentStoragePort` (put and get take an opaque `context`), and the `VIRUS_SCAN_PORT` and `DOCUMENT_STORAGE_PORT` symbols; `errors.ts`: add `virus_scan` to `PortName`.
- [x] 1.2 `packages/core/src/shared`: add actions `view_documents`, `upload_document`, `review_document` to `ROLE_ACTIONS` (officer, approver, loan ops, supervisor read; officer only writes); add the document DTOs (`DocumentsViewDto`, `DocumentRowDto`, `DocumentVersionDto`, `UploadDocumentBody`, `ReviewDocumentBody`, `DocumentContentDto`) and the document type and status lists.
- [ ] 1.3 Pure rules with unit tests in `packages/base/src/documents/`: `sniff(bytes)` (PDF, JPEG, PNG), the size cap, `resolveChecklist(items, {requestedAmount, employmentYears | null})` using the decimal helper (amount and employment conditions), and `rowStatus(latestVersion, latestReview)`.

## 2. Data

- [x] 2.1 `packages/base/src/migrations/1764005000000_case_documents.ts` (own range 1764005000000-1764005999999 only): tables `document_checklists`, `document_retention_rules`, `case_document_requirements`, `document_blobs`, `document_versions` (unique application, type, version, `retain_until`), `document_reviews`; `forbid_change()` trigger on all but `document_checklists`; `down` drops them. Register it where the other migrations are listed.
- [x] 2.2 Entities in `packages/base/src/entities.ts`; seed checklist `v1` (four rows) and the retention rules in `seed-data.ts` and `seed.ts` (ON CONFLICT DO NOTHING).

## 3. API implementation

- [ ] 3.1 Simulated scanner in `packages/base/src/simulators/` (EICAR string is infected; reads the `virus_scan` switch for outage, timeout and malformed); add `virus_scan` to `SIMULATOR_NAMES` and `MODES_FOR` (off, outage, timeout, malformed) in `packages/core/src/shared/simulators.ts`; database storage adapter; provide both in the simulators module.
- [ ] 3.2 `packages/base/src/documents/` module: `DocumentsService` (visibility through `ApplicationsService.canSee`, idempotent requirement pinning, scan through `IntegrationService.call` before the transaction, version insert under a row lock with `retain_until`, review, content read, history entries through `HistoryService.append` with equal before and after status, the scan-refused and scan-unreachable entries in their own transaction; the view groups non-required documents as Additional documents) and `DocumentsController` with the four routes and `@Roles`; export from `packages/base/src/index.ts`; wire `DocumentsModule` in `apps/api/src/app.module.ts` and set the JSON body limit to 8 MB in `configureApp`.
- [ ] 3.2a `DOCUMENT_STORED_HOOK` registry (a `DocumentStoredHooks` provider with `register(handler)`, empty by default) called after commit with ids, type, media type and storage key only (design decision 13); a throwing handler is logged without content and does not fail the upload.
- [ ] 3.3 Request validation with field errors (422) and file name handling (trim, length limit, never a path); make sure nothing logs a file name or content.

## 4. Tests (each Scenario of the delta specs)

- [ ] 4.1 AC-S5A-01, 02: checklist per amount (150,000.00, 150,000.01, 200,000.00), employment 1 year and 0 years (and no decision record), and the version in force at creation: a case created before a v2 checklist but first opened after it names v1, a case created after names v2.
- [ ] 4.2 AC-S5A-03: visibility and roles for documents, unknown case 404, and no-token 401 on each new route.
- [ ] 4.3 AC-S5A-04, 18: valid upload becomes version 1, row Received, record holds no extracted value.
- [ ] 4.4 AC-S5A-05: 422 for unknown type, a text file named `.pdf`, empty, bad base64, 5 MiB + 1 byte; 5 MiB accepted; nothing stored on each refusal.
- [ ] 4.5 AC-S5A-06, 07: EICAR refused, clean file carries `simulated: true`, the `virus_scan` switch at outage, timeout and malformed each gives 503 after the bounded attempts with nothing stored; only the demo operator in demo mode can set it, the three existing switches are unchanged, and `dev.spec.ts`, `switches.spec.ts` and the S3 simulators suite still pass; adapter conformance test for the scan port.
- [ ] 4.6 AC-S5A-08: every other role is 403 on upload; Declined and Booked cases are 409.
- [ ] 4.7 AC-S5A-09, 10, 11: version 2 keeps version 1 byte for byte; two parallel uploads end as versions 1 and 2; PUT, PATCH, DELETE are refused; direct UPDATE and DELETE on versions, blobs, reviews and requirements are rejected by the database; storage port never overwrites.
- [ ] 4.8 AC-S5A-12: download bytes match the SHA-256; the approver is 403 before the case is visible to them.
- [ ] 4.9 AC-S5A-13, 14, 15, 16: verify; reject with no, short and enough reason; a new version resets the row and keeps the old review; reviewing a non-latest version is 409; other roles are 403.
- [ ] 4.10 AC-S5A-17: summary 1 of 3 and an approval of the same case is not refused for documents.
- [ ] 4.10a AC-S5A-25: other and not-required documents are listed, reviewable, and left out of the summary.
- [ ] 4.11a AC-S5A-23: `retain_until` per type (5 and 3 years); a delete after the date is refused.
- [ ] 4.11b AC-S5A-24 (case-history MODIFIED requirements): a failed upload leaves no version and no entry; history entries for upload, scan-refused upload, scan-unreachable upload, verify and reject with equal before and after status, no file name or content, in order.
- [ ] 4.11 AC-S5A-19, 20: logs hold no file name or content and the storage key holds no part of the name; status and decision are unchanged after upload and review.
- [ ] 4.11c Hook (S5b attachment point): a registered handler is called once after a stored upload with no bytes or file name, not after a refused or failed one, and a throwing handler leaves the upload stored.
- [x] 4.12a Widen `setSwitch` and `resetSwitches` in `apps/api/src/test-utils.ts` to `virus_scan` before the scan tests, and reset it after each.
- [x] 4.12 AC-S5A-03 route list: update the exact route list in `apps/api/src/openapi.spec.ts` with the four routes and their roles.
- [ ] 4.13 AC-S5A-21: run the F1, F2 and S3 acceptance suites unedited, plus the whole api and base suites, lint and typecheck; paste the counts in the PR description.

## 5. Staff screen (apps/backoffice; load the `web-conventions` skill first)

- [ ] 5.1 `lib/documents-model.ts` (status words, size text, row actions per role, base64 helpers) with unit tests; `lib/resources.ts` and `lib/queries.ts` entries; the four routes in the proxy allow-list and in `server.test.ts` (it enumerates the allow-list).
- [ ] 5.2 `components/documents-panel.tsx` mounted in `case-view.tsx` as a disclosure that fetches only when opened; the "Simulated" label on the scan result and the retain-until date on each version. Build notes from the main session: the data hook is disabled (not only hidden) for Compliance and the demo operator (`enabled` is false unless the role can view documents and the panel is open); use the shared `Disclosure` component and `useFormat()` for sizes and dates.
- [ ] 5.3 AC-S5A-22, 25: tests for officer upload and verify, the Additional documents list, read-only for loan ops, a readable 422 message, and the layout check at 375 px and 1280 px. Walkthrough (step 5 of ship-change): download a file with the real API as the loan officer, and show the refusal as another role.

## 6. Docs (same PR)

- [x] 6.0 Rebased on develop (f37828a); ROADMAP rows for LND-DOC-001 and LND-PC-004 set to Partial with the two cuts, and two rows added to docs/deferrals.md.
- [ ] 6.1 `docs/assumptions.md`: next A-numbers for the assumptions in design.md; `docs/STATUS.md` rows and the priority counts (25 criteria) for `s5a-case-documents.md`; `docs/ROADMAP.md`: LND-DOC-001 and LND-PC-004 as Partial naming the two cuts (borrower-app upload, checklist configuration), LND-DOC-003 and LND-DOC-006 as Done; `docs/deferrals.md`: one row each for the two cuts; the other deferred requirements stay Deferred. Rebase on develop first (deferrals.md arrives with it) and edit only this slice's rows; `docs/architecture.md`: the documents module and the two ports.
- [ ] 6.2 Add AI evidence lines to `docs/submission/ai-evidence.md` per the definition of done; report the open questions in the PR description.
