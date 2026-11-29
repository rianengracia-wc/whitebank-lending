## ADDED Requirements

### Requirement: The case view has a Documents panel
The staff case view SHALL show a Documents panel to the roles that may read documents: the checklist with each row's status (Missing, Received, Verified, Rejected with its reason), the "x of y verified" summary, every version with its size, uploader, time and retain-until date, an Additional documents list with the same versions, downloads and actions, a download for each version, and the scan result labelled "Simulated". The loan officer SHALL also see an upload control with a type choice, and verify and reject actions (reject asks for a reason). The panel SHALL load its data only when opened, SHALL work at phone and desktop widths without horizontal scrolling or hidden actions, and SHALL show API errors as readable messages. Components render only: data comes through `lib/queries.ts` and `lib/resources.ts`, and screen logic is in pure functions in `lib/`.

#### Scenario: AC-S5A-22 the officer sees the checklist and can upload and verify
- **GIVEN** the loan officer opens a case with a Missing valid ID row
- **WHEN** they open the Documents panel, upload a PDF as valid ID and verify it
- **THEN** the row moves from Missing to Received to Verified, the version shows its size and a "Simulated" scan label

#### Scenario: AC-S5A-22 other roles see the panel read-only
- **GIVEN** loan ops opens a case that is Offer accepted or later
- **WHEN** they open the Documents panel
- **THEN** it shows the checklist, versions and downloads, and no upload, verify or reject control

#### Scenario: AC-S5A-22 a refused upload is explained
- **GIVEN** the loan officer picks a text file
- **WHEN** the API refuses it with 422
- **THEN** the panel shows the readable message and the list is unchanged

#### Scenario: AC-S5A-22 the panel fits phone and desktop widths
- **GIVEN** the panel is open at 375 px and at 1280 px
- **WHEN** the layout check runs
- **THEN** nothing scrolls horizontally and every action is reachable
