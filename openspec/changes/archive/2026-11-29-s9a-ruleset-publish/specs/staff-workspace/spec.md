## ADDED Requirements

### Requirement: Rule-set owners manage versions from one screen
The credit risk manager and tenant administrator SHALL see a rule-set screen that lists versions with a status badge (Draft, In review, Published, Archived), lets a maker create a draft, edit the bands and authority limits and submit it, lets a checker publish or reject with a reason, lets either start a rollback from an earlier version, and shows the diff against the Published version with the note that changes apply to new applications only. The screen SHALL only render: data comes through `lib/queries.ts` and `lib/resources.ts`, rules for allowed actions and field checks live in pure functions in `lib/`, and hiding an action by role is cosmetic (the API still denies it). It SHALL work at phone and desktop widths and follow the design contract (LND-PC-005, PRD 7.9, ADR-003 R4).

#### Scenario: AC-S9A-17 the version list shows badges and role-fitting actions
- **GIVEN** a Draft made by the signed-in user and an In review version made by someone else
- **WHEN** the screen loads
- **THEN** each version shows its badge, the own Draft offers Edit and Submit, the other's In review version offers Publish and Reject, and an own In review version offers neither

#### Scenario: AC-S9A-17 an API refusal is shown as a readable message
- **WHEN** the API answers 403 or 409 to an action
- **THEN** the screen shows a plain message and the list stays correct

#### Scenario: AC-S9A-17 the screen works at phone and desktop widths
- **WHEN** the screen is checked at phone width and at desktop width
- **THEN** the list, the form and the diff are readable without horizontal scrolling

#### Scenario: AC-S9A-17 other roles do not see the entry
- **WHEN** a loan officer, approver, loan ops or supervisor signs in
- **THEN** the navigation has no rule-set entry
