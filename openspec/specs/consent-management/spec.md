# consent-management Specification

## Purpose
Lets staff see, grant, revoke and grant again the consents a borrower gave (credit check, data processing, marketing, data sharing, and the terms consent from intake), with the text of the version each was given under, who changed it, when and why, and stops the actions that move a case forward while a credit check or data processing consent is revoked. Compliance reads the consent records across cases. All consent texts are simulated sample text.

## Requirements
### Requirement: Consent texts are versioned and immutable
The system SHALL keep one stored text per consent type and terms version, labelled simulated sample text, and SHALL NOT allow a stored text to be changed or removed. The consent types are the four of LND-CMP-001 (credit check, data processing, marketing, data sharing) and the terms consent F1 already records. A consent SHALL show the text of the version it was recorded under, whatever newer versions exist (LND-CMP-001, LND-INT-006).

#### Scenario: AC-S10B-01 each type has a text for the recorded version
- **GIVEN** the seeded data
- **WHEN** the texts for version v3.2 are read
- **THEN** credit check, data processing, terms, marketing and data sharing each have a text, each labelled simulated

#### Scenario: AC-S10B-01 the database refuses to change a text
- **GIVEN** a stored consent text
- **WHEN** a direct update or delete of it is attempted on the database
- **THEN** the database rejects it and the text is unchanged

#### Scenario: AC-S10B-02 a consent keeps the text of its own version
- **GIVEN** an application whose consents were recorded under v3.2 and a newer version v3.3 seeded afterwards
- **WHEN** the consents of the case are read
- **THEN** each shows the v3.2 text and the stored consent rows are unchanged

#### Scenario: AC-S10B-02 a grant records the version in force
- **GIVEN** the active rule set names terms version v3.3 and its texts are seeded
- **WHEN** a loan officer grants marketing consent
- **THEN** the consent shows version v3.3 and the v3.3 text

#### Scenario: AC-S10B-02 a version without a text still lists
- **GIVEN** a consent recorded under a version that has no stored text
- **WHEN** the consents of the case are read
- **THEN** the consent is listed with the text "text not on file"

### Requirement: Staff can view the consents of a case they may open
The API SHALL answer `GET /applications/:id/consents` with all consent types of the case: type, status (active, revoked or not given), terms version, text, channel, time, whether it is revocable, the action available to a loan officer (revoke, grant or none) and the event trail (granted, revoked, granted again, with who, when and, for a revocation, why). It SHALL also list the actions the revoked consents block, empty when none. F1's stored consents SHALL show as the first grant of their type and SHALL NOT be rewritten. Visibility SHALL be the same as for the case itself (LND-WF-002).

#### Scenario: AC-S10B-03 the consents of a fresh case
- **GIVEN** an application created with its three required consents
- **WHEN** a loan officer reads its consents
- **THEN** credit check, data processing and terms are active with version v3.2, text, channel "staff" and the F1 time, marketing and data sharing are "not given", credit check, data processing, marketing and data sharing are revocable and terms is not

#### Scenario: AC-S10B-06 F1 records are untouched
- **GIVEN** an application created through the F1 intake
- **WHEN** the consents are read, granted and revoked
- **THEN** the three F1 consent rows and the `consents` of the application response are exactly as created

#### Scenario: AC-S10B-05 no blocked actions when nothing is revoked
- **WHEN** a loan officer reads the consents of a case with none revoked
- **THEN** the list of blocked actions is empty

#### Scenario: AC-S10B-04 a role that cannot open the case cannot read its consents
- **GIVEN** an application still at Submitted or Auto-approved
- **WHEN** loan ops reads its consents
- **THEN** the answer is 403 and nothing is returned

#### Scenario: AC-S10B-04 unknown and malformed ids
- **WHEN** a loan officer reads the consents of an id that does not exist or is not a valid id
- **THEN** each answers 404

### Requirement: A loan officer can grant and re-grant a consent
The API SHALL let a loan officer grant a consent that is not given (marketing or data sharing) or grant a revoked consent again, with `POST /applications/:id/consents/:type/grant`. The grant SHALL record the officer, the time, the terms version in force and channel "staff", SHALL be stored append-only, and SHALL NOT change the application status, offer or decision record. Only a loan officer SHALL be allowed, and a case under Compliance review SHALL refuse it (LND-CMP-001, ADR-003).

#### Scenario: AC-S10B-07 an optional consent is granted
- **GIVEN** an application whose marketing consent is not given
- **WHEN** a loan officer grants marketing consent
- **THEN** it is active with the officer, the time, the version in force and channel "staff", and the application status, offer and decision record are unchanged

#### Scenario: AC-S10B-08 a revoked consent is granted again
- **GIVEN** a revoked data processing consent
- **WHEN** a loan officer grants it again
- **THEN** it is active under the version in force and its trail shows the first grant, the revocation and the new grant

#### Scenario: AC-S10B-09 an active consent and terms cannot be granted
- **WHEN** a loan officer grants a consent that is already active, or the terms consent
- **THEN** each answers 409 and nothing is stored

#### Scenario: AC-S10B-09 unknown type or case
- **WHEN** a loan officer grants a type that is not one of the consent types, or on a case that does not exist
- **THEN** each answers 404 and nothing is stored

#### Scenario: AC-S10B-10 other roles cannot grant
- **WHEN** an approver, loan ops, the supervisor, Compliance or the demo operator grants a consent
- **THEN** each answers 403 and nothing changes

#### Scenario: AC-S10B-10 a case under Compliance review is read-only
- **GIVEN** a case escalated to Compliance
- **WHEN** a loan officer grants one of its consents
- **THEN** the answer is 409 saying the case is under Compliance review and nothing changes

#### Scenario: AC-S10B-17 simultaneous grants produce one
- **WHEN** two grants of the same optional consent arrive at the same moment
- **THEN** exactly one succeeds, the other answers 409, and one grant and one history entry exist

### Requirement: A loan officer can revoke a revocable consent with a reason
The API SHALL let a loan officer revoke an active credit check, data processing, marketing or data sharing consent with `POST /applications/:id/consents/:type/revoke` and a reason of 3 to 500 characters. The revocation SHALL record the officer, the time and the reason, SHALL be stored append-only, and SHALL NOT change the application status, offer or decision record. The terms consent SHALL NOT be revocable. Only a loan officer SHALL be allowed (LND-CMP-001, ADR-003).

#### Scenario: AC-S10B-11 a data processing consent is revoked
- **GIVEN** an application with three active consents
- **WHEN** a loan officer revokes data processing with the reason "borrower withdrew at branch"
- **THEN** that consent is revoked with the officer, the time and the reason, the other two stay active, and the application status, offer and decision record are unchanged

#### Scenario: AC-S10B-11 an optional consent is revoked
- **GIVEN** an active marketing consent
- **WHEN** a loan officer revokes it with a reason
- **THEN** it is revoked with the officer, the time and the reason

#### Scenario: AC-S10B-12 a missing, blank or over-long reason is rejected
- **WHEN** a loan officer revokes with no reason, a blank reason, or a reason of 501 characters
- **THEN** each answers 422 naming the field "reason" and nothing is stored

#### Scenario: AC-S10B-12 an unknown consent type or case
- **WHEN** a loan officer revokes a type that is not one of the consent types, or on a case that does not exist
- **THEN** each answers 404 and nothing is stored

#### Scenario: AC-S10B-13 other roles cannot revoke
- **WHEN** an approver, loan ops, the supervisor, Compliance or the demo operator revokes a consent
- **THEN** each answers 403 and nothing changes

#### Scenario: AC-S10B-14 terms cannot be revoked
- **WHEN** a loan officer revokes the terms consent
- **THEN** the answer is 409 saying the terms consent cannot be revoked and nothing changes

#### Scenario: AC-S10B-14 a second revocation, or a consent never given, is refused
- **GIVEN** a consent already revoked, and a marketing consent that was never given
- **WHEN** a loan officer revokes each
- **THEN** each answers 409 and the earlier record is unchanged

#### Scenario: AC-S10B-14 a case under Compliance review is read-only
- **GIVEN** a case escalated to Compliance
- **WHEN** a loan officer revokes one of its consents
- **THEN** the answer is 409 saying the case is under Compliance review and nothing changes

#### Scenario: AC-S10B-17 simultaneous revocations produce one
- **WHEN** two revocations of the same consent arrive at the same moment
- **THEN** exactly one succeeds, the other answers 409, and one revocation and one history entry exist

### Requirement: Compliance can review consent records across cases
The API SHALL answer `GET /consent-records` for Compliance only, with the consent records across all cases, newest change first: application reference, applicant name, consent type, status (active or revoked; a consent that is not given is not a record), terms version, channel, time and actor of the latest change, and the reason when revoked. It SHALL accept filters for status and type, SHALL answer at most 200 rows and state the total, and SHALL be read-only. It does not open the cases themselves (LND-CMP-001, PRD Compliance navigation).

#### Scenario: AC-S10B-26 records across cases are listed
- **GIVEN** three applications, one with a revoked data processing consent
- **WHEN** Compliance reads the consent records
- **THEN** every consent of the three applications is listed with application reference, applicant name, type, status, version, channel, latest change time and actor, the revoked one shows its reason, and the newest change comes first

#### Scenario: AC-S10B-26 filters narrow the list
- **WHEN** Compliance filters by status "revoked", and by type "marketing"
- **THEN** only matching records are returned and the total counts only them

#### Scenario: AC-S10B-27 other roles cannot read it
- **WHEN** a loan officer, approver, loan ops, the supervisor or the demo operator reads the consent records, and a client with no token does
- **THEN** each of the five roles answers 403 and the unauthenticated client 401

#### Scenario: AC-S10B-27 Compliance cannot change a consent
- **WHEN** Compliance tries to grant or revoke a consent, or to write to the consent records
- **THEN** grant and revoke answer 403 and no write route exists

#### Scenario: AC-S10B-28 bad filters are rejected
- **WHEN** Compliance filters by a status or type that does not exist
- **THEN** the answer is 422 naming the field and nothing is returned

#### Scenario: AC-S10B-28 an empty result is not an error
- **WHEN** Compliance filters by a type and status that no record has
- **THEN** the answer is 200 with an empty list and a total of 0

### Requirement: Consent events are stored append-only
The system SHALL store every grant and revocation as an event that the database refuses to update or delete, and SHALL derive a consent's current status from its latest event, or from the F1 consent when there are no events (LND-CMP-010).

#### Scenario: AC-S10B-16 the database refuses to change an event
- **GIVEN** a stored consent event
- **WHEN** a direct update or delete of it is attempted on the database
- **THEN** the database rejects it and the event is unchanged

#### Scenario: AC-S10B-16 the order of events is kept
- **GIVEN** a consent granted, revoked and granted again
- **WHEN** its trail is read
- **THEN** the events appear oldest first and the status is active

### Requirement: A revoked consent blocks the actions that move the case forward
While a credit check or data processing consent is revoked on a case that is not Booked or Declined, the API SHALL refuse with 409 naming the revoked consent, and change nothing, each of: recommend, approve a referral, accept the offer, prepare a booking, approve a booking, retry a booking. A revoked marketing or data sharing consent SHALL block nothing. Granting the revoked consent again SHALL lift the block. The API SHALL still allow reading the case, its history and consents, declining a referral and the read-only decision replay. A revocation on one case SHALL NOT affect another case (LND-CMP-001).

#### Scenario: AC-S10B-18 each blocked action is refused
- **GIVEN** a case in the status each action needs and its credit check consent revoked
- **WHEN** the matching role tries to recommend, approve a referral, accept the offer, prepare a booking, approve a booking or retry a booking
- **THEN** each answers 409 naming the credit check consent, and the status, history, booking and core records are unchanged

#### Scenario: AC-S10B-18 a data processing revocation blocks the same actions
- **GIVEN** a case with its data processing consent revoked
- **WHEN** the loan officer accepts the offer
- **THEN** the answer is 409 naming the data processing consent and nothing changes

#### Scenario: AC-S10B-19 optional consents block nothing
- **GIVEN** a case with marketing and data sharing consents revoked
- **WHEN** the loan officer accepts the offer and loan ops prepares the booking
- **THEN** both succeed

#### Scenario: AC-S10B-20 a re-grant lifts the block
- **GIVEN** an Auto-approved case whose credit check consent is revoked and accept-offer answered 409
- **WHEN** a loan officer grants the credit check consent again and then accepts the offer
- **THEN** the offer is accepted

#### Scenario: AC-S10B-21 reading and declining stay possible
- **GIVEN** a Recommended case with a consent revoked
- **WHEN** the approver declines it, and any permitted user reads the case, its history and its consents
- **THEN** the decline succeeds with its reason codes and the reads answer 200

#### Scenario: AC-S10B-21 a booked loan still answers its replay
- **GIVEN** a Booked application whose consent is revoked afterwards
- **WHEN** the booking approval is replayed with the same idempotency key
- **THEN** the stored loan is returned and nothing new is created

#### Scenario: AC-S10B-21 another case is unaffected
- **GIVEN** a revoked consent on one application of an applicant
- **WHEN** a different application is accepted and booked
- **THEN** it proceeds as before

#### Scenario: AC-S10B-22 nothing changes while no consent is revoked
- **GIVEN** the F1, F2, F6, S3 and S3b flows with all consents active
- **WHEN** their acceptance suites run unedited
- **THEN** every one passes
