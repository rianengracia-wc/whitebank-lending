# Consents module (LND-CMP-001)

Versioned, viewable, revocable consents on top of the three F1 records. Everything is our own API and database; no
external provider is involved, and every consent text is simulated sample text (assumptions A52 to A57).

## Data

- `application_consents` (F1): the first grant of credit check, data processing and terms. Never written here.
- `consent_events`: every grant, re-grant and revocation (append-only: a trigger refuses UPDATE and DELETE, ADR-005).
  A consent's status is its latest event, else the F1 row, else "not given" (marketing and data sharing). One function,
  `statusOf` in `consent-state.ts`, decides it for the view, the guard and the write rules.
- `consent_texts`: the text per type and terms version, seeded, append-only, labelled simulated.

## What it does

- `GET /applications/:id/consents`: the five consents with status, version, text, channel, time, revocable, the action
  available, the trail and the actions the revoked consents block. Same visibility as the case (`ApplicationsService.get`).
- `POST /applications/:id/consents/:type/grant` and `.../revoke` (reason 3 to 500 characters): loan officer only. One
  transaction on the application row lock: `assertWritable` (Compliance review is read-only), the status rule, the
  event, and a history entry (`grant_consent` or `revoke_consent`, status unchanged). Terms is refused with 409.
- `GET /consent-records`: Compliance only, read-only, across cases, filters `status` and `type`, at most 200 rows without `limit` (with `limit` and `offset` it pages the whole set, up to 100 a page, and `X-Total-Count` equals `total`) and the
  total. Guarded by `@Roles('compliance')`, not a `ROLE_ACTIONS` entry (see design decision 11).
- `assertNotRevoked(m, app)`: called beside `assertWritable` in recommend, approval (not decline), accept-offer, prepare,
  approve-booking and retry. While credit check or data processing is revoked it answers 409 naming the consent.
  Booked and Declined cases are never blocked, so a booking replay stays idempotent (ADR-004).

## Not here

Borrower view, a consent text editor with maker-checker, data subject requests (LND-CMP-004) and expiry; see
docs/deferrals.md.
