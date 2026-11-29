## ADDED Requirements

### Requirement: Acting on a case in the wrong state returns 409
An action SHALL be allowed only in the state that permits it. Recommending on a case that is not Referred, approving or declining a case that is not Recommended (a Declined case, for instance), and marking an offer accepted before the application is approved SHALL each answer 409 with a readable message, and nothing SHALL change (LND-WF-005).

#### Scenario: AC-S3-27 a recommendation on a case that is not referred
- **GIVEN** Maria's application is Auto-approved
- **WHEN** a loan officer records a recommendation on it
- **THEN** the answer is 409 with a readable message and no recommendation is stored

#### Scenario: AC-S3-27 an approval of a Declined case
- **GIVEN** Ramon's application, or a knockout decline, is Declined
- **WHEN** an approver approves it
- **THEN** the answer is 409 and the status and history are unchanged

#### Scenario: AC-S3-27 an offer marked accepted before approval
- **GIVEN** Joel's application is Referred or Recommended
- **WHEN** a loan officer marks the offer accepted
- **THEN** the answer is 409 and the status is unchanged

#### Scenario: AC-S3-27 the message is readable
- **WHEN** any of the requests above is refused
- **THEN** the body is problem JSON whose detail says in plain words what state the case is in and what was refused, with no internal names or stack
