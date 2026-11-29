# S9a Rule set publishing under maker-checker (S9a)

Priority: Must = the core of the slice; Should = cut first if time runs short.

Slice: S9a, the first cut of S9 (ROADMAP). Source: PRD P1, 7.9 (the shared versioning pattern), LND-DEC-003, LND-PC-005, LND-PC-006, LND-WF-005, LND-NFR-011.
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
| AC-S9A-05 | A different user with the credit risk manager or tenant administrator role approves and publishes an In review version: status Published, the previous published version becomes Archived, the checker and time are recorded. | LND-DEC-003, LND-WF-005 | S, U | Must |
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

## Must not change
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S9A-19 | With no draft published, F1 (Maria 742 grade A auto-approved and booked), F2 (Joel referred, counter-offer PHP 120,000 over 36 months, approver limit PHP 1,000,000) and F6 (Ramon declined and escalated to Compliance) behave exactly as before, and their acceptance tests pass with no change to their expectations (only the set-up of the two AC-F1-10 tests that insert a rule set changes). | LND-PC-006 | S (existing tests) | Must |
| AC-S9A-20 | The decision record shape, the replay endpoint and the decision engine (`decide`) are unchanged; an unpublished version is never read by either. | LND-NFR-011 | S | Must |

## Cut from this slice (not built, listed in the design notes)
- Effective dates on a rule set (LND-DEC-003 "with effective dates"): a version takes effect when published.
- Editing knockouts, the scorecard, referral triggers or reason codes; a free-form JSON editor.
- Versioning for configuration other than the rule set (products, workflows, templates; LND-PC-005 beyond rule sets), and export and import (LND-PC-007).
- Test harness, shadow mode and champion/challenger (LND-DEC-004, LND-AIS-007).
- A configurable list of maker-checker actions and a configurable approver set (LND-WF-005 beyond the two roles).
- Multiple products or tenants: one seeded product and tenant.
