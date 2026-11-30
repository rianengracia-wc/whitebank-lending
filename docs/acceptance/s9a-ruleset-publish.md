# S9a Rule set publishing under maker-checker (S9a)

Priority: Must = the core of the slice; Should = cut first if time runs short.

Slice: S9a, the first cut of S9 (ROADMAP). Source: PRD P1, 7.9 (the shared versioning pattern), LND-DEC-003 (built completely, with effective dates), LND-PC-006, LND-WF-005 (for rule sets), LND-NFR-011. LND-PC-005 (versioning of all configuration) is deferred as a whole requirement (docs/deferrals.md); rows below that cite it use the PRD 7.9 draft, review, publish and rollback pattern for the rule set only.
How this connects to F1, F2 and F6: the seeded rule set v2 stays the one in force, so Maria (F1), Joel (F2) and Ramon (F6) decide exactly as before; a rule-set change only affects applications submitted after its effective date, and an application keeps the version it was pinned to for its recommendation, approval limit, booking and replay.
Keys as in f1-auto-approve.md. Tests are named with the AC id. S/I/U = success / invalid input / unauthorized test required. All services SIMULATED.
Roles: the PRD has rule changes drafted by one of a credit risk manager or the tenant administrator and approved by the other, "whichever did not draft them" (PRD 6.3, LND-WF-005). Both roles are new and are seeded (assumption A-S9a-1).
What a draft may change: the decision bands (approve and refer minimum score, maximum auto-approval amount) and the approver authority limits. Everything else in the rule set is copied unchanged from the version the draft starts from (assumption A-S9a-2).
Not repeated here, already covered and must stay green: replay of a decision against its stored version (AC-F1-16), the decision record is immutable (AC-F1-15), authority limit boundary (AC-F2-14), Ramon's sanctions decline (AC-S3-16).

## Draft and review
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S9A-01 | A credit risk manager or tenant administrator creates a draft from the currently published version; it gets the next version number, status Draft, the maker recorded, and the published version is untouched. | LND-PC-005 | S, U | Must |
| AC-S9A-02 | A draft can change the bands and the authority limits; a change to anything else is rejected. A draft with approve minimum below refer minimum, no authority limits at all, a negative limit, or money that is not a decimal string with at most two decimals is rejected and nothing is stored. | LND-DEC-003, P1 | I | Must |
| AC-S9A-03 | The maker submits the draft for review: status In review, and it can no longer be edited. Only the maker may submit; a Draft or In review version is never used for a new application. | LND-PC-005 | S, I, U | Must |
| AC-S9A-04 | Reading a draft shows a diff against the published version (changed fields with old and new values) and the note that changes apply to new applications only. | LND-PC-005, 006 | S | Should |

## Publish under maker-checker
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S9A-05 | A different user with the credit risk manager or tenant administrator role approves and publishes an In review version: status Published, the checker and time are recorded. With no effective date it is in force at once and the previous version reads as Archived; with a date ahead it is scheduled and the previous version stays in force until then. The approve confirmation on the screen says so. | LND-DEC-003, LND-WF-005 | S, U | Must |
| AC-S9A-06 | The maker cannot approve their own draft, checked in the service inside the transaction; the response is 403 and the version stays In review. | LND-WF-005, ADR-003 R2 | I, U | Must |
| AC-S9A-07 | Publishing a version that is not In review (Draft, Published, Archived), or one drafted from a Published version that has since been replaced, returns 409 and changes nothing. Two simultaneous publishes of the same version publish once. | LND-PC-005 | I | Must |
| AC-S9A-08 | The checker (never the maker) may reject an In review version with a reason; it returns to Draft with the reason shown and is never published. | LND-PC-005 | S, I | Should |
| AC-S9A-09 | Every draft, submit, reject, publish and rollback is recorded with actor, time and version in an append-only change log that can be read by the two rule-set roles. | LND-NFR-011, P3 | S, U | Must |

## Pinning
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S9A-10 | An application submitted after a publish is pinned to and decided with the newly published version; its decision record names that version. | LND-PC-006 | S | Must |
| AC-S9A-11 | An application submitted before the publish keeps its pinned version: its later steps (recommendation, approval authority limit, booking) use the old version's values, and replaying its decision still matches the stored record. | LND-PC-006, LND-NFR-011 | S | Must |
| AC-S9A-12 | Publishing does not rewrite or delete any earlier version, so every decision record's version can still be loaded; an Archived version is still readable, and the database refuses to change or delete a version that has left Draft. | LND-NFR-011 | S | Must |

## Rollback
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S9A-13 | Rollback to an earlier version creates a new version (the next number) with that version's bands and authority limits, in status Draft, and then follows the same submit, review and publish steps with a different checker. No existing version is edited. | LND-PC-005 | S, I, U | Must |
| AC-S9A-14 | After a rollback is published, new applications are decided with the restored values; applications decided in between keep the version they were pinned to. | LND-PC-005, 006 | S | Must |
| AC-S9A-15 | Rolling back to a version that does not exist returns 404; rolling back to the version that is currently published returns 409. | LND-PC-005 | I | Should |

## Access and screen
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S9A-16 | Every rule-set route rejects a missing token with 401 and any role other than credit risk manager and tenant administrator (loan officer, approver, loan ops, supervisor, compliance, demo operator) with 403; the two new roles get 403 on every case, booking and approval route. | LND-NFR-009, ADR-003 | U | Must |
| AC-S9A-17 | The staff screen lists the versions with a status badge (Draft, In review, Published, Archived); a maker can create a draft, edit the two groups of fields, submit; a checker can publish or reject; rollback starts a draft from an earlier version. The screen only renders and hides actions by role; the API still denies them. It works at phone and desktop widths. | PRD 7.9 | UI test | Should |
| AC-S9A-18 | Seeded demo flow: the credit risk manager drafts v3 and submits it, the tenant administrator publishes it, a new application is decided under v3 and an application opened before stays on v2. | LND-PC-006 | S | Should |

## Effective dates (LND-DEC-003)
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S9A-21 | A maker may set an effective date and time on a draft or clear it. A date that is not a valid date-time, or is not in the future, is rejected and nothing is stored. A draft with no date takes effect when it is approved. | LND-DEC-003 | S, I | Must |
| AC-S9A-22 | Approval publishes the version with its effective date. A version whose date is still ahead is Published but not in force: new applications keep using the version in force until that moment, and from then on new applications are pinned to the new version. Nothing is archived at approval; the earlier version shows as Archived once a newer one is in force. | LND-DEC-003, LND-PC-006 | S | Must |
| AC-S9A-23 | An effective date must come after that of the latest approved version: approving a version that would take effect before or together with it returns 409 and changes nothing. A requested date that has already passed when the checker approves becomes the approval time. | LND-DEC-003 | S, I | Must |
| AC-S9A-24 | Each version is read with its effective date, whether it is in force, and its state. A version that is scheduled shows when it takes effect. A rollback to a version that is Published but not yet in force, or to the one in force, returns 409. | LND-DEC-003 | S, I | Must |
| AC-S9A-25 | The screen shows each version's effective date and in-force or scheduled state, and the maker sets or clears the date on a draft with a date-time field that is checked before the request. | LND-DEC-003, PRD 7.9 | UI test | Must |

## Screen completeness (LND-DEC-003)
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S9A-26 | The two rule-set roles can read the change log on the screen: every draft, edit, submit, reject, publish and rollback with who, which version, when and the note, oldest first from the API (the console has shown it newest first and a page at a time since S14a, AC-S14A-26). | LND-NFR-011, P3 | S, U, UI test | Must |
| AC-S9A-27 | The two rule-set roles can read the approvers by name (`GET /rulesets/approvers`); every other role gets 403 and no token gets 401. The screen shows approver limits and diff rows by name, never by id. | LND-DEC-003 | S, U, UI test | Must |
| AC-S9A-28 | On the screen the maker adds an authority limit for an approver the draft does not yet have, chosen by name, and edits amounts; an empty or invalid amount blocks Save before any request. The limit is saved through the existing edit route. | LND-DEC-003 | UI test, S | Must |
| AC-S9A-29 | Rollback validates the copied bands and limits like a draft: a rollback to v1 (no authority limits) answers 422 and creates nothing. Submit and approve validate again against the current approvers: an invalid version answers 422 and does not change state. | LND-DEC-003, LND-PC-005 | I | Must |
| AC-S9A-30 | The database allows a status change only from draft to in_review, in_review to draft or published, and published to archived, and refuses a change of the maker, approver or publication time once set; published to draft followed by a config edit fails. | LND-NFR-011 | S | Must |
| AC-S9A-31 | A draft whose requested date has passed can be edited when the same date is sent back (or the screen leaves it unchanged); a changed date is still checked as future. | LND-DEC-003 | I, UI test | Should |
| AC-S9A-32 | The effective-date field is read and written in the tenant time zone, and its label names the zone. | LND-DEC-003 | UI test | Should |
| AC-S9A-33 | Rule-set screen accessibility: limit errors are linked to their input, focus moves to a newly added limit, the approver label does not repeat while loading, the Details toggle names its region, and opening another version keeps unsaved edits. | PRD 7.9 | UI test | Should |

## Must not change
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S9A-19 | With no draft published, F1 (Maria 742 grade A auto-approved and booked), F2 (Joel referred, counter-offer PHP 120,000 over 36 months, approver limit PHP 1,000,000) and F6 (Ramon declined and escalated to Compliance) behave exactly as before, and their acceptance tests pass with no change to their expectations (only the set-up of the two AC-F1-10 tests that insert a rule set changes). | LND-PC-006 | S (existing tests) | Must |
| AC-S9A-20 | The decision record shape, the replay endpoint and the decision engine (`decide`) are unchanged; an unpublished version is never read by either. | LND-NFR-011 | S | Must |

## Cut from this slice (not built, listed in the design notes)
- Editing knockouts, the scorecard, referral triggers or reason codes; a free-form JSON editor.
- LND-PC-005, versioning of all configuration (products, workflows, templates), as a whole requirement: those configuration types have no editor in the MVP, so there is nothing to version. Export and import (LND-PC-007).
- Test harness against historical applications (LND-DEC-004, slice S9b, starts after S9a merges); shadow mode and champion/challenger (LND-AIS-007).
- A configurable list of maker-checker actions and a configurable approver set (LND-WF-005 beyond the two roles).
- Multiple products or tenants: one seeded product and tenant.
