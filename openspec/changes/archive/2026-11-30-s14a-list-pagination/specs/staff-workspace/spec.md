## MODIFIED Requirements

### Requirement: Rule-set owners manage versions from one screen
The credit risk manager and tenant administrator SHALL see a rule-set screen that lists versions with a status badge (Draft, In review, Published, Archived) and each version's effective date with whether it is in force or scheduled, lets a maker create a draft, set or clear its effective date, edit the bands and authority limits, add an authority limit for an approver chosen by name, and submit it, lets a checker publish or reject with a reason, lets either start a rollback from an earlier version, shows the diff against the version the draft follows with approvers named and the note that changes apply to new applications only, and shows the change log, newest first and a page at a time. Approvers SHALL always be shown by name, never by id. The screen SHALL only render: data comes through `lib/queries.ts` and `lib/resources.ts`, rules for allowed actions and field checks live in pure functions in `lib/`, and hiding an action by role is cosmetic (the API still denies it). It SHALL work at phone and desktop widths and follow the design contract (LND-DEC-003, PRD 7.9, ADR-003 R4).

#### Scenario: AC-S9A-17 the version list shows badges and role-fitting actions
- **GIVEN** a Draft made by the signed-in user and an In review version made by someone else
- **WHEN** the screen loads
- **THEN** each version shows its badge, the own Draft offers Edit and Submit, the other's In review version offers Publish and Reject, and an own In review version offers neither

#### Scenario: AC-S9A-17 an API refusal is shown as a readable message
- **WHEN** the API answers 403 or 409 to an action
- **THEN** the screen shows a plain message and the list stays correct

#### Scenario: AC-S9A-17 the screen works at phone and desktop widths
- **WHEN** the screen is checked at phone width and at desktop width
- **THEN** the list, the form, the diff and the change log are readable without horizontal scrolling

#### Scenario: AC-S9A-17 other roles do not see the entry
- **WHEN** a loan officer, approver, loan ops or supervisor signs in
- **THEN** the navigation has no rule-set entry

#### Scenario: AC-S9A-25 the effective date and state are shown and the date is edited
- **GIVEN** v2 in force, v3 scheduled and an own Draft v4
- **WHEN** the screen loads and the maker sets a date on v4
- **THEN** v2 shows in force, v3 shows when it takes effect, v4 shows its date, and a date that is not in the future disables Save with a message

#### Scenario: AC-S9A-26 the change log is shown
- **GIVEN** v3 was drafted, submitted and approved
- **WHEN** the screen loads
- **THEN** a change log lists those steps newest first with who, version, time and note

#### Scenario: AC-S14A-26 the change log is read a page at a time
- **GIVEN** a change log of more than 25 steps
- **WHEN** the screen loads
- **THEN** the 25 newest steps show, newest first, with the pager; the next page shows the 25 before them

#### Scenario: AC-S9A-27 approvers are shown by name
- **GIVEN** a draft with a limit for Rina Aquino
- **WHEN** the form and the diff are shown
- **THEN** the limit is labelled Rina Aquino and no approver id appears

#### Scenario: AC-S9A-28 the maker adds a limit for an approver
- **GIVEN** an own Draft with a limit for Rina only, and a second approver in the approvers list
- **WHEN** the maker chooses the second approver by name, enters an amount and saves
- **THEN** the edit request carries both limits, and an empty or invalid amount disables Save before any request
