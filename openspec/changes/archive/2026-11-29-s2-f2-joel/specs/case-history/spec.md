## ADDED Requirements

### Requirement: The referral steps are recorded with their actors and the override reason
The history SHALL record, in order and with actor and time, the referral (by the system, naming the primary trigger), the recommendation (by the loan officer, with the override reason code and rationale), the approval, decline or escalation (by the approver, with the amount and limit for an escalation), the offer acceptance, the booking preparation and the booking approval. Every role that may see the case SHALL be able to read it (LND-WF-011).

#### Scenario: AC-F2-21 Joel's journey is readable across the four roles
- **GIVEN** Joel's application was referred, recommended by Paolo, approved by Rina, accepted, prepared by Marco and approved by Ella
- **WHEN** a loan officer reads its history
- **THEN** the entries appear in order with the system, Paolo, Rina, Paolo, Marco and Ella as actors, the referral entry names RF_THIN_FILE, and the recommendation entry carries the reason code and the rationale

#### Scenario: AC-F2-21 an escalation is recorded with the amount and the limit
- **GIVEN** an approval above Rina's limit was blocked
- **WHEN** the history is read
- **THEN** an Escalated entry names Rina, the amount and the limit

#### Scenario: AC-F2-21 the history of a case respects the visibility rule
- **GIVEN** a Referred application without a recommendation
- **WHEN** an approver asks for its history
- **THEN** the answer is 403
