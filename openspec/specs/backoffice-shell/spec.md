# backoffice-shell Specification

## Purpose
Gives bank staff a single application shell to sign in to and work from later, usable on a phone and on a desktop, so every later screen has a place to live.

## Requirements

### Requirement: Backoffice renders an application shell
The backoffice SHALL render, at its root address, a shell showing the product name, a navigation area with a placeholder entry, and an empty content area, and SHALL NOT show any lending data or action in this slice.

#### Scenario: Open the backoffice
- **WHEN** a user opens the backoffice root address
- **THEN** the page shows the product name, a navigation area with a placeholder entry, and an empty content area

#### Scenario: No lending behavior yet
- **WHEN** a user opens the backoffice root address
- **THEN** the page offers no application, decision, approval or booking action

### Requirement: Shell is usable at phone and desktop widths
The shell SHALL be usable at a phone width of 375 px and a desktop width of 1280 px, with no horizontal scrolling and the navigation reachable at both widths.

#### Scenario: Phone width
- **GIVEN** a viewport 375 px wide
- **WHEN** a user opens the backoffice root address
- **THEN** the page does not scroll horizontally and the navigation can be opened from a visible control

#### Scenario: Desktop width
- **GIVEN** a viewport 1280 px wide
- **WHEN** a user opens the backoffice root address
- **THEN** the page does not scroll horizontally and the navigation is visible alongside the content

### Requirement: Unknown addresses show a readable not-found page
The backoffice SHALL answer an unknown address with a readable not-found page inside the shell, and SHALL NOT expose a stack trace or internal error text.

#### Scenario: Unknown address
- **WHEN** a user opens an address that does not exist
- **THEN** the page states that it was not found, offers a way back to the root address, and shows no stack trace
