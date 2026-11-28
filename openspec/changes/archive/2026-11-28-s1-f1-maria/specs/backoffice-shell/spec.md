## REMOVED Requirements

### Requirement: Backoffice renders an application shell
**Reason**: Replaced by real sign-in, role-based navigation and screens, so the root no longer shows only a placeholder.
**Migration**: See the `staff-workspace` capability.

## MODIFIED Requirements

### Requirement: Shell is usable at phone and desktop widths
The shell SHALL be usable by a signed-in user at a phone width of 375 px and a desktop width of 1280 px, with no horizontal scrolling and the navigation reachable at both widths. A user who is not signed in sees the sign-in screen instead.

#### Scenario: Phone width
- **GIVEN** a signed-in user and a viewport 375 px wide
- **WHEN** the user opens any screen
- **THEN** the page does not scroll horizontally and the navigation can be opened from a visible control

#### Scenario: Desktop width
- **GIVEN** a signed-in user and a viewport 1280 px wide
- **WHEN** the user opens any screen
- **THEN** the page does not scroll horizontally and the navigation is visible alongside the content

### Requirement: Unknown addresses show a readable not-found page
The backoffice SHALL answer an unknown address from a signed-in user with a readable not-found page inside the shell, and SHALL NOT expose a stack trace or internal error text. A user who is not signed in is sent to the sign-in screen first.

#### Scenario: Unknown address
- **GIVEN** a signed-in user
- **WHEN** the user opens an address that does not exist
- **THEN** the page states that it was not found, offers a way back to the home screen, and shows no stack trace