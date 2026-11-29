## Why

PRD LND-CMP-001 asks for granular consents (credit check, data processing, marketing, data sharing) that are captured, versioned, viewable and revocable where law allows. F1 already records three consents (credit check, data processing, terms) per application with timestamp, terms version and channel, and then nothing can be done with them: the text a borrower agreed to is not kept, staff cannot see it, marketing and data sharing do not exist, and a borrower who withdraws consent at the branch cannot be honoured. This slice builds LND-CMP-001 completely on top of the F1 records, without changing F1, F2 or F6.

## What Changes

- Versioned consent texts: a seeded, immutable text per consent type and version (v3.2 is what F1 records), labelled simulated sample text.
- A staff view of a case's consents (`GET /applications/:id/consents`): five consents (credit check, data processing, terms, marketing, data sharing) with status (active, revoked, not given), version, text, channel, time, revocable or not, the event trail, and the actions the revoked consents block.
- Grant and re-grant (`POST /applications/:id/consents/:type/grant`, loan officer only): marketing and data sharing are optional and granted after intake; a revoked consent can be granted again under the version in force.
- Revoke (`POST /applications/:id/consents/:type/revoke`, loan officer only, reason required): credit check, data processing, marketing and data sharing are revocable; terms is not.
- Grants and revocations are append-only consent events, each with a case history entry that leaves the status unchanged. F1's consent rows and `ApplicationDto` are not touched; the status of a consent is its latest event, or the F1 row when there is none.
- A revoked credit check or data processing consent blocks, with 409: recommend, approve a referral, accept the offer, prepare a booking, approve a booking, retry a booking. A re-grant lifts the block. Marketing and data sharing block nothing. Reads, decline, the decision replay and any case already Booked or Declined are never blocked.
- A staff screen: the existing Consent section of the case view gains status, trail, text on request, Grant and Revoke controls with reason and confirmation for loan officers, and a notice naming the blocked actions.
- A read-only "Consent records" list for Compliance across cases (`GET /consent-records`, Compliance only, filters for status and type), shown on the existing Compliance page. The PRD's Compliance navigation lists "Consent records" against CMP-001, so it belongs in this slice.
- Acceptance criteria: `docs/acceptance/s10b-consent-management.md` (written first, from the PRD).

Deferred at requirement level (each is another requirement or outside this system, none is part of LND-CMP-001): borrower-facing consent view or login (borrower channels, S7), consent text editor with maker-checker (S9 Configuration), data subject requests and retention (LND-CMP-004, S10). Consent expiry has no PRD requirement and is not planned. The Reports navigation has no consent report, so none is planned. All consent text and versions are simulated; no external provider is involved.

PRD: LND-CMP-001, LND-INT-006, LND-WF-011, LND-CMP-010 (append-only record). No ticket key (AGENTS.md says none in this project).

## Capabilities

### New Capabilities
- `consent-management`: texts, view, grant and re-grant, revoke, event record, what a revocation blocks.

### Modified Capabilities
- `case-history`: ADDED requirement that grants, re-grants and revocations append an entry whose status does not change; MODIFIED "History is written with its state change" (an entry never exists without its change) to cover consent changes.
- `staff-workspace`: ADDED requirements for the consent screen on the case view and the consent records list on the Compliance page (the existing consent checkboxes requirement is untouched).
- `access-control`: MODIFIED "The Compliance and demo operator roles exist and are narrow" to add the read-only `GET /consent-records`; ADDED requirement that the four consent routes are guarded and in the route list test.

## Impact

- `packages/core` (shared): consent DTOs, constants for the consent types, the revocable set and the blocked actions, `grant_consent` and `revoke_consent` actions for the loan officer.
- `packages/base`: new module `consents/` (service, controller), entities `ConsentTextEntity` and `ConsentEventEntity`, one migration (two append-only tables, `1764004000000_consent_management`, inside this slice's reserved range), seed of v3.2 texts for the five types, a guard call beside `assertWritable` in the six blocked actions.
- `apps/backoffice`: `lib/resources.ts`, `lib/queries.ts`, a pure model in `lib/`, the Consent section of `components/case-view.tsx`, a consent records list on the existing Compliance page.
- Existing tests touched: `apps/api/src/openapi.spec.ts` is extended (route list), nothing else edited. `ROLE_ACTIONS` gains two actions for the loan officer (checked: no test asserts the loan officer list exactly). The Compliance list and navigation are deliberately not changed, because `roles.spec.ts:40` (AC-S3-24) and `nav.test.ts:13` assert them exactly: the consent records endpoint is guarded by `@Roles('compliance')` and the list sits on the existing `/compliance` page.
- Docs in the same PR: `docs/assumptions.md` (next A-numbers), `docs/STATUS.md`, `docs/ROADMAP.md` (LND-CMP-001 from Deferred to In, noting the Reports deferral), a README in the new module.
- Shared files likely to conflict with parallel slices: `roles.ts`, `entities.ts`, `seed-data.ts`, `app.module.ts`, `case-view.tsx`; rebase on develop before the PR (s10a is merged).
- Existing databases need the new migration and a reseed for the texts. No change to `AGENTS.md`, `docs/adr`, `openspec/config.yaml` or agent files.
