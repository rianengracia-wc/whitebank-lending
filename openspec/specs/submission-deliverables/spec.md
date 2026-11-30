# submission-deliverables Specification

## Purpose
Keeps the submission documents (design notes and AI evidence in docs/submission) within the challenge limits, covering the required parts and diagrams, linking only to files that exist, and honest about what is simulated or not done.
## Requirements
### Requirement: AI evidence stays within the word limit
`docs/submission/ai-evidence.md` SHALL exist and SHALL contain at most 500 words, counting everything except its title line. It SHALL cover the task and context given, one reviewed AI output, how it was verified, a correction or rejection (or the verification done if there was none), what the AI did versus what the human decided and owns, the tool used, and material limitations.

#### Scenario: Evidence within the limit
- **GIVEN** an evidence file of 480 words under its title
- **WHEN** the deliverables check runs
- **THEN** the check passes for the evidence file

#### Scenario: Evidence over the limit
- **GIVEN** an evidence file of 501 words under its title
- **WHEN** the deliverables check runs
- **THEN** the check fails and names the file and its word count

#### Scenario: Evidence missing a required topic
- **GIVEN** an evidence file with no heading for limitations
- **WHEN** the deliverables check runs
- **THEN** the check fails and names the missing topic

### Requirement: Design notes stay within the page budget and cover seven parts
`docs/submission/design-notes.md` SHALL exist, SHALL have these seven parts as numbered `##` headings in order: problem and scope; one referred-loan journey; system view; lifecycle and data model; security boundaries; three technical decisions; limitations and next steps. Its body SHALL be at most 3,000 words (the budget for 6 pages) and at least 1,500 (4 pages), not counting the title line, Mermaid code blocks and a final `## References` section. The notes SHALL record the assumptions and the known limitations (Mechanics: Detailed Expected Output 1.6, 2.3).

#### Scenario: Notes within budget with all parts
- **GIVEN** design notes with the seven headings and 2,900 words in the body
- **WHEN** the deliverables check runs
- **THEN** the check passes for the notes

#### Scenario: Notes under the floor
- **GIVEN** design notes with 1,499 words in the body
- **WHEN** the deliverables check runs
- **THEN** the check fails on the body count

#### Scenario: Notes over budget
- **GIVEN** design notes with 3,001 words in the body and a 400-word References section
- **WHEN** the deliverables check runs
- **THEN** the check fails on the body count and the References words are not counted

#### Scenario: A part is missing
- **GIVEN** design notes without the security boundaries heading
- **WHEN** the deliverables check runs
- **THEN** the check fails and names the missing part

#### Scenario: Three decisions
- **GIVEN** design notes whose decisions part lists two decisions
- **WHEN** the deliverables check runs
- **THEN** the check fails because exactly three decisions are required

### Requirement: Design notes include the two required diagrams
The design notes SHALL contain a component diagram that shows the UI, backend, data store, decision logic and the simulated bureau and core banking, with the simulated parts marked, and a state diagram or data model of the application lifecycle through decision, approval and booking that shows where the decision record and loan account are created. Diagrams SHALL be Mermaid code blocks in the Markdown file.

#### Scenario: Both diagrams present
- **GIVEN** design notes with a component diagram in part 3 and a state diagram in part 4
- **WHEN** the deliverables check runs
- **THEN** the check passes the diagram rule

#### Scenario: Lifecycle diagram missing
- **GIVEN** design notes with no Mermaid block under part 4
- **WHEN** the deliverables check runs
- **THEN** the check fails and names part 4

### Requirement: Deliverables cite only what exists
Every relative link in the two deliverable files SHALL resolve to a file in the repository.

#### Scenario: Broken link
- **GIVEN** a deliverable that links to `docs/adr/099-missing.md`
- **WHEN** the deliverables check runs
- **THEN** the check fails and names the file and the link

### Requirement: Deliverables are honest about simulated and unfinished parts
The design notes SHALL state which parts are simulated (bureau, KYC, core, disbursement) and which are deferred or held (deployment, video, e2e suite), and SHALL NOT claim a capability that docs/STATUS.md lists as not done.

#### Scenario: Simulated and held items are stated
- **WHEN** a reviewer reads the limitations part
- **THEN** it names the simulated services and lists deployment and the video as held

#### Scenario: No claim of an unfinished item
- **GIVEN** docs/STATUS.md lists a row as Not started
- **WHEN** the reviewer compares the notes with docs/STATUS.md
- **THEN** the notes do not describe that row as built

