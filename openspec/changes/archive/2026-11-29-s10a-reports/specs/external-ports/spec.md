## ADDED Requirements

### Requirement: The simulated KYC/AML result can mark a related party
The KYC/AML port result MAY carry a boolean `relatedParty`; when it is absent it SHALL mean false, so every existing persona and caller is unchanged. A value that is not a boolean SHALL be a malformed reply and be treated as unavailable (malformed replies requirement). One test persona SHALL be a related party, with an otherwise clean KYC/AML result, deterministic and labelled simulated like the others. The existing persona answers (Maria, Joel, Ramon) SHALL NOT change (LND-CMP-006, LND-IH-007).

#### Scenario: AC-CMP-01 the related-party persona is repeatable
- **WHEN** the simulated KYC/AML is asked about the related-party persona twice
- **THEN** both answers mark a related party with identical content, labelled simulated

#### Scenario: AC-CMP-06 the existing personas are not related parties
- **WHEN** the simulated KYC/AML is asked about Maria, Joel and Ramon
- **THEN** none is marked as a related party and their answers are the same as before

#### Scenario: AC-CMP-01 a malformed flag is unavailable, not a referral for a related party
- **GIVEN** a KYC/AML reply whose `relatedParty` is the text "yes"
- **WHEN** the reply is checked
- **THEN** it is malformed and the application is handled as KYC/AML unavailable
