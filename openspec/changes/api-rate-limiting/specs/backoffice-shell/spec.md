## ADDED Requirements

### Requirement: The logo leads to the role's home screen
The shell SHALL make the logo and product name a link to the home screen of the signed-in role, in both the sidebar and the phone header.

#### Scenario: AC-RL-06 the logo links home
- **GIVEN** a signed-in loan operations user on any screen
- **WHEN** they select the logo or product name
- **THEN** they go to `/booking`, the home of their role

#### Scenario: AC-RL-07 no home, no link
- **GIVEN** a shell given no home address
- **WHEN** it renders
- **THEN** the logo and name are plain text, not a link
