# Screen brief: s10b-consent-management

Status: draft, describing the screens as built in commit `0d34b7a`; awaiting the product owner's confirmation before the `/impeccable critique`.
Mode: Operate (staff console), web only, 375 px to 2560 px. Visual authority: `DESIGN.md` (Ledger Desk) and `PRODUCT.md`; behaviour: `specs/consent-management/spec.md`, `specs/staff-workspace/spec.md` and `docs/acceptance/s10b-consent-management.md`. No new page, no new navigation entry, no new app: both screens live inside existing pages.

## 1. Consent section of the case view (every case role sees it; a loan officer acts)

- **Job and role:** see which consents a borrower gave, under which text version, and what a withdrawal has stopped; a loan officer records a withdrawal at the branch, grants an optional consent, or grants a withdrawn one again. Route: the existing `/applications/{id}`, inside the existing "Consent" section, below the F1 summary. The API enforces who may act; the buttons only follow it.
- **Elements, in order:**
  1. The F1 consent summary, unchanged (the checklist and the one line "granted, terms version, channel").
  2. **Blocked-actions notice** (only while credit check or data processing is revoked): a muted bar, announced as a status, reading "The credit check consent is revoked. These actions are blocked until it is granted again: recommend, approve a referral, accept the offer, prepare a booking, approve a booking, retry a booking."
  3. **The five consents as a list**, one row each: the name (Credit check, Data processing, Terms, Marketing, Data sharing) with its status word (Active in green, Revoked in red, Not given in grey), and under it one line such as "Active since Nov 29, 2026, 9:00 AM, terms v3.2" ("Not given" for an optional consent never granted).
  4. **Button per row** (loan officer only, outline style): "Revoke" on an active revocable consent, "Grant" on a consent that is not given or revoked; none on Terms.
  5. **"Text and history" disclosure** per consent that was ever given: the consent text of the version it was recorded under, the note "Simulated sample text", and one line per event ("Granted by Paolo Tan, <time>, terms v3.2, via staff"; "Revoked by ..., Reason: ...").
  6. **Revoke dialog** (confirmation): title "Revoke the credit check consent?", a line saying the reason is recorded with the name and time, a required "Reason" text area with a live hint ("Give a reason of 3 to 500 characters. 0 characters." then "Ready to revoke."), Cancel and a "Revoke" button that stays disabled until the reason is valid.
  7. **Grant dialog** (confirmation): title "Record the marketing consent?", a line saying it is stored with the officer's name, the time and the terms version in force, Cancel and "Grant".
- **States:** loading skeleton; after a change the list, the notice and the trail refresh; an API refusal (409 Compliance review, already revoked, 422 reason) shows its message under the row and the page keeps working; if the consents cannot be loaded a quiet status line "The consent details could not be loaded." with a "Reload consents" button (a status, not an alert, so the case page keeps one alert for its own action errors).
- **Primary action:** Revoke (loan officer). The case's own actions (accept offer, book, recommend) are unchanged; while blocked they answer the API's 409 message through their existing error display.
- **Roles:** approver, loan ops, supervisor and Compliance see the list, the text, the trail and the notice, and no buttons.
- **Accessibility:** the dialogs are alert dialogs with a described confirm button; the reason has a label and a described hint; status is words, not colour alone; targets are 44 px.
- **Phone:** each row wraps, the button drops below the text; no sideways scroll at 375 px.
- **Not on this screen:** re-ordering, bulk changes, editing a consent text, any borrower-facing control.
- **AC ids:** AC-S10B-23, 24, 25 (UX); AC-S10B-03 to 14 (what is shown and allowed).

## 2. Consent records list on the Compliance page (Compliance only)

- **Job and role:** let Compliance review consent records across all cases without opening the cases: who consented or withdrew, to what, under which version, when, and why. Route: the existing `/compliance`, below the escalated-case queue. Shown only to Compliance (the API answers 403 to every other role); the Compliance navigation keeps its single entry.
- **Elements, in order:**
  1. Section heading "Consent records".
  2. **Two filters** side by side from 640 px, stacked on a phone, with labels: "Status" (Any status, Active, Revoked) and "Consent type" (Any type and the five types), both the shared `Select`.
  3. **Count line**, announced as a status: "12 consent records", "1 consent record", "No consent records", or "Showing the newest 200 of 450 consent records".
  4. **The list**, newest change first, one row per consent: the applicant's name with the short case reference, the consent name with its status word, and a detail line "terms v3.2, via staff, revoked Nov 29, 2026, 10:00 AM by Paolo Tan" (or "last granted ..."), with "Reason: ..." under it for a revocation. Rows are not links: Compliance cannot open ordinary cases.
- **States:** loading skeleton; empty text "No consent records"; an API error as an alert with "Try again".
- **Primary action:** none; read only.
- **Accessibility:** a section labelled by its heading, labelled filters, status words, a status line for the count.
- **Phone:** filters stack, rows wrap their three groups; no sideways scroll.
- **Not on this screen:** export, paging beyond 200 rows, per-case drill-down, any change to a consent.
- **AC ids:** AC-S10B-29 (UX); AC-S10B-26 to 28 (what is shown and refused).
