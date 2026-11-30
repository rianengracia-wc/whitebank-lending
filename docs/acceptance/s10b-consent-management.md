# Consent management: four types, versions, view, grant, revoke, re-grant (S10b, LND-CMP-001)

Priority: Must = needed for the requirement to be complete; Should = cut first if time runs short. The Mechanics doc does not name consent management, so nothing here is a Mechanics requirement.

Slice: S10b. Source: PRD LND-CMP-001 ("granular consents (credit check, data processing, marketing, data sharing) captured, versioned, viewable and revocable where law allows"), LND-INT-006 (consent record: type, terms version, timestamp, channel), LND-WF-011 (history), LND-CMP-010 (append-only trail), LND-NFR-009 and ADR-003 (server-side permissions), data model "Consent record".
Keys as in f1-auto-approve.md. S/I/U = success / invalid input / unauthorized test required. All consent texts and terms versions are SIMULATED sample data. No external provider is involved: everything is our own API and database, so there is nothing to put behind a port.
Builds on the three consents F1 already stores (credit check, data processing, terms; AC-F1-07). F1, F2 and F6 behavior and their acceptance suites do not change (AC-S10B-22).

## How it connects to F1, F2 and F6
F1 records the three required consents at intake; this slice reads them as each consent's first grant and never rewrites them. In F1 (Maria) and F2 (Joel), a loan officer can revoke a credit check or data processing consent and the next forward step (accept offer, recommend, approve, book) is refused with 409 until it is granted again; with nothing revoked, F1, F2 and F6 behave exactly as before and their suites run unedited (AC-S10B-22). F6 (Ramon, declined and escalated to Compliance) stays read-only: grants and revokes on it answer 409, and Compliance still reads its consents in the records list.

## Requirement and deferrals
LND-CMP-001 is built completely: all four types, captured, versioned, viewable and revocable where law allows, with backend rules, role guards, history entries, a staff screen and a test per criterion.
Deferred at requirement level (each is another requirement with its own row in docs/ROADMAP.md, none is part of LND-CMP-001):
- Borrower-facing consent view or login: borrower channels (S7). Borrowers are not users of this system.
- Consent text editor with maker-checker: the Configuration module (S9, LND-PC-005 style versioning); texts here are seeded.
- Data subject access and correction requests, retention and deletion: LND-CMP-004 (S10; its own "Data subject requests" screen in the Compliance navigation).
- Consent expiry: no PRD requirement names it, so it is not planned.
Restored into this slice (the PRD's Compliance navigation lists "Consent records" against CMP-001): a read-only consent records list for Compliance across cases (AC-S10B-26 to 29). The Reports navigation has no consent report (RPT-001 to 007 and CMP-003 only), so none is planned.

## Rules fixed for this slice
- Types: the four of LND-CMP-001 (credit check, data processing, marketing, data sharing) plus the terms consent F1 already records. Credit check, data processing and terms are required at intake (F1, unchanged). Marketing and data sharing are optional: they are not asked at intake and are granted later by a loan officer.
- Revocable (where law allows): credit check, data processing, marketing, data sharing. Terms is not revocable (it is the contract basis; assumption recorded in docs/assumptions.md).
- A revoked credit check or data processing consent blocks these actions on that case: recommend, approve a referral, accept the offer, prepare a booking, approve a booking, retry a failed booking. A revoked marketing or data-sharing consent blocks nothing. Reading the case, its history or consents, declining a referral, the read-only decision replay, and anything on a case already Booked or Declined are never blocked.
- Compliance reads consent records across cases, read-only (a list inside the existing Compliance page); Compliance cannot grant, revoke or open other cases.
- Granting an optional consent, revoking, and granting again after a revoke are all done by a loan officer (they take the borrower's request at the branch; assumption recorded). Current state of a consent is its latest event; F1's stored consent is its first grant.

## Consent text versions
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S10B-01 | Each consent type (the four of LND-CMP-001 and terms) has a seeded, immutable text per version (v3.2 is the version F1 records). The text is labelled simulated sample text. The database refuses an UPDATE or DELETE of a stored text. | LND-CMP-001, ADR-005 | S, I | Must |
| AC-S10B-02 | A consent shows the text of the version it was recorded under, even after a newer version is seeded; a grant or re-grant records the version in force at that time (the active rule set's terms version, as in F1). A consent whose version has no stored text shows "text not on file" and still lists. | LND-CMP-001, LND-INT-006 | S, I | Must |

## Viewing a case's consents
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S10B-03 | `GET /applications/:id/consents` returns all five consents of the case (credit check, data processing, terms, marketing, data sharing), each with type, status (active, revoked or not given), terms version, text, channel, time, whether it is revocable, the action available (revoke, grant or none), and its event trail (granted, revoked, granted again, each with who, when and why for a revocation). | LND-CMP-001 | S | Must |
| AC-S10B-04 | The view follows the case visibility of `GET /applications/:id` (loan officer all; approver recommended; loan ops and supervisor from Offer accepted; Compliance only its escalated cases; demo operator none): a role that cannot open the case gets 403, an unknown id 404, a malformed id 404. | LND-WF-002 | S, I, U | Must |
| AC-S10B-05 | Every response states which actions the revoked consents block (empty when none), so the screen does not decide it. | LND-CMP-001 | S | Must |
| AC-S10B-06 | F1's three stored consents show as granted at their F1 time, version and channel; their rows and `ApplicationDto.consents` are unchanged; marketing and data sharing show "not given" until granted. | LND-INT-006 | S | Must |

## Granting and re-granting
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S10B-07 | `POST /applications/:id/consents/:type/grant` by a loan officer grants a marketing or data-sharing consent that is not given: it becomes active with the officer, time, version in force and channel "staff", and the case status, offer and decision record are unchanged. | LND-CMP-001 | S | Must |
| AC-S10B-08 | A loan officer can grant a revoked credit check, data processing, marketing or data-sharing consent again: it becomes active under the version in force and its trail shows the revoke and the new grant. | LND-CMP-001 | S | Must |
| AC-S10B-09 | Granting is refused with 409 for a consent that is already active, and for terms (never revocable, so never regranted); an unknown type or a case that does not exist is 404. Nothing is stored. | LND-CMP-001, ES-1 | I | Must |
| AC-S10B-10 | Only a loan officer can grant; approver, loan ops, supervisor, Compliance and demo operator get 403 and nothing changes. A case under Compliance review refuses a grant with 409 (read-only). | LND-CMP-011, ADR-003 | U, I | Must |

## Revoking
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S10B-11 | A loan officer revokes an active credit check, data processing, marketing or data-sharing consent with a reason (3 to 500 characters). The consent becomes revoked with the officer, the time and the reason; nothing else about the case changes (status, offer, decision record). | LND-CMP-001 | S | Must |
| AC-S10B-12 | A missing, blank or over-long reason is rejected with a field-level error and nothing is stored. An unknown consent type is 404 and a case that does not exist is 404. | LND-CMP-001, ES-1 | I | Must |
| AC-S10B-13 | Only a loan officer can revoke; approver, loan ops, supervisor, Compliance and demo operator get 403 and nothing changes. | LND-CMP-011, ADR-003 | U | Must |
| AC-S10B-14 | Revoking terms is refused with 409 and a clear message; revoking a consent that is already revoked, or an optional consent that was never given, is refused with 409 and keeps the earlier record unchanged; a case under Compliance review refuses with 409 (read-only). | LND-CMP-001 | I | Must |

## History and the event record
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S10B-15 | Every grant, re-grant and revocation appends one case history entry: actor, action ("grant_consent" or "revoke_consent"), time, the status unchanged before and after, and a note with the consent type, terms version and, for a revocation, the reason (and for a re-grant, that it is a re-grant). A refused request appends nothing. The history stays append-only. | LND-WF-011, LND-CMP-010 | S, I | Must |
| AC-S10B-16 | Consent events (granted, revoked) are stored append-only: the database refuses an UPDATE or DELETE of one, and the order of events is kept. | LND-CMP-010, ADR-005 | S, I | Must |
| AC-S10B-17 | Two simultaneous revocations of the same consent produce one revocation and one history entry, the other request gets 409; two simultaneous grants of the same optional consent behave the same. | LND-NFR-005 | S | Should |

## What a revoked consent blocks
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S10B-18 | With a credit check or data processing consent revoked, recommending, approving a referral, accepting the offer, preparing a booking, approving a booking and retrying a booking each answer 409 naming the revoked consent, and change nothing (status, history, booking, core records). One test per action, and a data processing case for at least one action. | LND-CMP-001, LND-INT-006 | S, I | Must |
| AC-S10B-19 | A revoked marketing or data-sharing consent blocks none of those actions. | LND-CMP-001 | S | Must |
| AC-S10B-20 | Granting the revoked credit check or data processing consent again lifts the block: the same action that answered 409 now succeeds. | LND-CMP-001 | S | Must |
| AC-S10B-21 | The same case can still be read, its history and consents read, and a referral declined; a case that was Booked or Declined before the revocation keeps answering booking replays with the stored loan (ADR-004). A consent revoked on one case blocks nothing on another case of the same applicant. | LND-CMP-001, LND-BKG-004 | S | Must |
| AC-S10B-22 | With no consent revoked, every F1, F2, F6, S3 and S3b acceptance test passes unedited (the check is a clean run of those suites, not new tests). | LND-CMP-001 | S | Must |

## Staff screen
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S10B-23 | The existing case view lists the five consents with status, version, event trail and (on request) the text; a loan officer sees Revoke on an active revocable consent (with a reason field and a confirmation) and Grant on a consent that is not given or revoked; other roles see neither. The API still decides (AC-S10B-10, 13). | LND-CMP-001, LND-PLT-001 | UI test | Must |
| AC-S10B-24 | After a change the case view shows who, when and why, and a notice naming the blocked actions as the API reports them; a blocked action used anyway shows the API's 409 message. API errors appear as messages, never a blank page. | LND-CMP-001 | UI test | Must |
| AC-S10B-25 | The F1 consent summary on the case view stays as it was when nothing was changed; the screen works at phone and desktop widths and adds no new app. | PLT, Mechanics 6.1 | UI test | Should |

## Compliance consent records (PRD Compliance navigation: "Consent records")
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S10B-26 | `GET /consent-records` returns the consent records across all cases, newest change first: application reference, applicant name, consent type, status (active or revoked; "not given" is not a record), terms version, channel, time and actor of the latest change, and the reason when revoked. It can be filtered by status and by type, answers at most 200 rows, and states the total. | LND-CMP-001, PRD navigation "Compliance: Consent records" | S, I | Must |
| AC-S10B-27 | Only Compliance can read it; loan officer, approver, loan ops, supervisor and demo operator get 403, and a missing token 401. It is read-only: there is no write route, and Compliance still gets 403 on grant and revoke (AC-S10B-10, 13). | LND-CMP-011, ADR-003 | U | Must |
| AC-S10B-28 | An unknown status or type filter is rejected with a field-level error and nothing is returned; an empty result is an empty list, not an error. | ES-1 | I | Must |
| AC-S10B-29 | The existing Compliance page shows a "Consent records" list with the status and type filters, an empty state and API errors as messages; it works at phone and desktop widths; Compliance's navigation is unchanged (one entry, `/compliance`) and no other role sees the list. | LND-CMP-001, Mechanics 6.1 | UI test | Must |
