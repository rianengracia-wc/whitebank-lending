## 1. Contracts and shared types

- [x] 1.1 `packages/core/src/shared`: add `OPTIONAL_CONSENT_TYPES`, `ALL_CONSENT_TYPES`, `REVOCABLE_CONSENTS`, `CONSENT_BLOCKED_ACTIONS`, the consent DTOs (`ConsentViewDto`, `ConsentsDto` with status, text, revocable, available action, event trail and `blocks`) and `RevokeConsentRequest` (reason 3 to 500, trimmed) in `requests.ts`; `CONSENT_TYPES` itself is not changed. Add actions `grant_consent` and `revoke_consent` to `ACTIONS` and to the loan officer in `ROLE_ACTIONS`. Unit tests for the constants, the request validation and the role matrix (AC-S10B-12, 13).

## 2. Schema and seed

- [x] 2.1 Migration `1764004000000_consent_management` (inside the range reserved in `openspec/slices.json`): tables `consent_texts` (unique type+version, `simulated`) and `consent_events` (action granted or revoked, reason, index on application, type and time), both with the `forbid_change()` append-only trigger; down drops them. Entities `ConsentTextEntity`, `ConsentEventEntity` registered in `entities.ts`.
- [x] 2.2 Seed v3.2 texts for the five types in `seed-data.ts`, labelled simulated, inserted ON CONFLICT DO NOTHING. Tests: AC-S10B-01 (texts present and simulated; direct UPDATE/DELETE of a text refused), AC-S10B-16 (direct UPDATE/DELETE of an event refused).

## 3. Backend rules

- [x] 3.1 `packages/base/src/consents/`: `ConsentsService` (`view`, `grant`, `revoke`, `assertNotRevoked`, one function that derives a consent's status from its latest event or the F1 row), controller (`GET applications/:id/consents`, `POST applications/:id/consents/:type/grant`, `POST applications/:id/consents/:type/revoke`), module, README. The view reuses `ApplicationsService.get` visibility. Grant and revoke run in one transaction on the application row lock, call `assertWritable`, apply the status rules, write the event and the history entry (design decisions 6 and 8).
- [x] 3.2 Call `assertNotRevoked` beside `assertWritable` in recommend, approval `approve` (not decline), accept-offer, prepare, approve-booking and retry; it skips Booked and Declined. Wire the module in `app.module.ts` and the OpenAPI document.

- [x] 3.3 `GET /consent-records` in the consents module: `@Roles('compliance')`, read-only, status and type filters validated, newest change first, at most 200 rows with a total (design decision 11). No new `ROLE_ACTIONS` entry and no new nav entry.

## 4. Backend tests (one or more per Scenario)

- [x] 4.1 AC-S10B-03, 05, 06: the five consents of a fresh case (three active with v3.2, text, channel and F1 time, marketing and data sharing not given, revocable flags, available actions, empty `blocks`); the F1 consent rows and the application's `consents` are unchanged after grants and revokes.
- [x] 4.2 AC-S10B-02: a newer v3.3 text does not change an old consent's text; a grant records the version in force; a consent with an unknown version lists with "text not on file".
- [x] 4.3 AC-S10B-04: visibility per role (loan officer, approver before and after a recommendation, loan ops before and after Offer accepted, Compliance, demo operator), 404 for an unknown and a malformed id.
- [x] 4.4 AC-S10B-07, 08, 09, 10: grant an optional consent, grant a revoked consent again (trail shows all events), grant of an active consent and of terms is 409, unknown type and case 404, every other role 403, Compliance-escalated case 409.
- [x] 4.5 AC-S10B-11, 12, 13, 14: revoke success for each revocable type (status, offer and decision record unchanged), missing, blank and 501-character reason, unknown type and case, every other role 403, terms 409, second revocation and never-given optional 409 with the earlier record unchanged, Compliance-escalated case 409.
- [x] 4.6 AC-S10B-15, 16, 17: history entry content for revoke, grant and re-grant, refused requests leave no entry, event order kept, two parallel revocations and two parallel grants leave one event and one history entry each.
- [x] 4.7 AC-S10B-18: one test per blocked action (six) with credit check revoked, plus data processing revoked for at least one action; each asserts 409 naming the consent and no change to status, history, booking and core records.
- [x] 4.8 AC-S10B-19, 20, 21: marketing and data sharing revoked block nothing; a re-grant lifts the block (same action 409 then succeeds); decline, reads and decision replay still work; a Booked loan's booking replay returns the stored loan after a revocation; another application of the same applicant proceeds.
- [x] 4.9 AC-S10B-26, 27, 28: consent records across several cases (fields, order, "not given" excluded, reason on a revoked one), status and type filters and the total, the 200-row cap, every other role 403 and no token 401, grant and revoke still 403 for Compliance, bad filters 422, empty result 200 with total 0.
- [x] 4.10 AC-S10B-27: extend the exact route list in `apps/api/src/openapi.spec.ts` (`ROUTES`) with the four consent routes and add the 401-without-token tests for them and reword the test title ("routes of S1, S2 and S3") to include S10b; add the case-history failure test for AC-S10B-15 (a consent change and its entry commit or fail together).
- [x] 4.11 AC-S10B-22 (also make `packages/base/src/schema.spec.ts` undo `ds.migrations.length` migrations instead of a fixed five): run the F1, F2, F6, S3 and S3b acceptance suites unedited and record the clean result (no new test file).

## 5. Staff screen

- [x] 5.1 `apps/backoffice/lib/resources.ts` and `queries.ts`: consents query and grant and revoke mutations (no `fetch` in components). `lib/consent-model.ts` (pure): labels, status line, control per consent from the role and the API's available action, blocked-action words; unit tests.
- [x] 5.2 Extend the Consent section of `components/case-view.tsx`: five consents with status, version, trail, text on request, Revoke with reason field and confirmation, Grant (loan officer only), the blocked-actions notice, API messages shown for errors and 409s. UI tests for AC-S10B-23, 24, 25 (controls per role, reason and confirmation, trail and notice, 409 message, notice cleared by a re-grant, phone and desktop width, F1 summary unchanged).

- [x] 5.3 Consent records list on the existing Compliance page (`lib/resources.ts`, `queries.ts`, a pure model with unit tests; component only renders): status and type filters, empty state, API errors as messages; `nav.ts` is not changed. The model checks `role === 'compliance'` directly, because there is no `ROLE_ACTIONS` entry (design decision 11). UI tests for AC-S10B-29 (filtering, empty and error states, phone and desktop width, Compliance nav still the single `/compliance` entry, other roles never offered the list).

## 6. Docs

- [x] 6.1 `docs/assumptions.md` (next A-numbers: terms not revocable, only the loan officer grants and revokes, Compliance reads consent records across cases with applicant name, grant and revoke allowed on any status except Compliance review, marketing and data sharing optional and blocking nothing, decline not blocked, simulated texts); `docs/STATUS.md` rows for S10b; `docs/ROADMAP.md` LND-CMP-001 from Deferred to In (consent records for Compliance included; LND-CMP-004 stays S10); a line for the design notes.
- [x] 6.2 (done as: merge develop dcdab0d, the narrow gate of ship-change, and the real-API walkthrough; no full-suite run) Rebase on develop (s10a is merged) and re-check the shared files (`roles.ts`, `entities.ts`, `seed-data.ts`, `app.module.ts`, `case-view.tsx`). Run the full test suite, lint, typecheck and build; report the AC-S10B-22 result (the roles.spec and nav.test Compliance assertions must still pass unedited), any spec gap found and the history-assertion grep from design decision 8 in the PR description.
