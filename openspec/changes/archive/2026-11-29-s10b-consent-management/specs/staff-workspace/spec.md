## ADDED Requirements

### Requirement: The case view shows, grants and revokes consents
The staff UI SHALL show each consent of a case on the existing case view with its status, terms version, event trail and, on request, its text; SHALL offer a loan officer a Revoke control (with a reason field and a confirmation) on an active revocable consent and a Grant control on a consent that is not given or revoked; and SHALL, after a change, show who, when and why and a notice naming the blocked actions as the API reports them. Other roles SHALL NOT see these controls; the API decides what is allowed. The screen SHALL add no new app and SHALL keep the F1 consent summary when nothing was changed (LND-CMP-001).

#### Scenario: AC-S10B-23 a loan officer sees the right controls
- **GIVEN** a case with three active required consents and marketing and data sharing not given
- **WHEN** a loan officer opens it
- **THEN** credit check and data processing show Revoke, terms shows no control, marketing and data sharing show Grant, and an approver or loan ops opening a case they may see shows none of these

#### Scenario: AC-S10B-23 revoking asks for a reason and a confirmation
- **WHEN** the loan officer starts a revocation
- **THEN** a reason field and a confirmation are shown, and an empty or too short reason is not submitted and shows the message "Give a reason of 3 to 500 characters." (the same wording the API returns as the field error for `reason`)

#### Scenario: AC-S10B-24 the change and its effect are shown
- **GIVEN** a consent revoked by Paolo with a reason
- **WHEN** the case view is read
- **THEN** it shows the consent as revoked with Paolo, the time and the reason in its trail, and a notice naming the blocked actions

#### Scenario: AC-S10B-24 a blocked action shows the API message
- **GIVEN** a case with a revoked credit check consent
- **WHEN** a user presses a blocked action
- **THEN** the API's 409 message is shown and the page keeps working

#### Scenario: AC-S10B-24 granting again clears the notice
- **GIVEN** a case with a revoked consent and the blocked-actions notice
- **WHEN** the loan officer grants the consent again
- **THEN** the consent shows active, its trail has the new grant and the notice is gone

#### Scenario: AC-S10B-25 nothing changes without a change
- **GIVEN** a case where no consent was granted or revoked
- **WHEN** the case view is rendered at phone and at desktop width
- **THEN** the F1 consent summary reads as before and no horizontal scroll appears

#### Scenario: AC-S10B-23 the reason field is focused when the revoke dialog opens
- **WHEN** the loan officer opens the revoke dialog
- **THEN** the keyboard focus is in the reason field, so the reason can be typed at once

### Requirement: The Compliance page lists consent records
The staff UI SHALL show Compliance a "Consent records" list on the existing Compliance page with filters for status and type, an empty state and the API's error messages, without adding a navigation entry and without showing the list to any other role. It SHALL work at phone and desktop widths (LND-CMP-001, PRD Compliance navigation "Consent records").

#### Scenario: AC-S10B-29 Compliance sees the list and filters it
- **GIVEN** consent records across cases, one revoked
- **WHEN** Compliance opens the Compliance page and filters by status "revoked"
- **THEN** the list shows only the revoked record with its reason, type, version and the time and actor of the change

#### Scenario: AC-S10B-29 navigation is unchanged and other roles see nothing
- **WHEN** each role's navigation and the Compliance page are rendered
- **THEN** Compliance still has the single entry to the Compliance page, and no other role is offered the consent records list

#### Scenario: AC-S10B-29 empty and error states
- **WHEN** no record matches the filters, or the API answers with an error
- **THEN** the page shows an empty state or the error message and keeps working at phone and desktop width

#### Scenario: AC-S10B-29 the filters can be cleared
- **GIVEN** a status or type filter is set
- **WHEN** Compliance presses "Clear filters"
- **THEN** both filters return to "Any" and the whole list shows again, and the button is not offered while no filter is set
