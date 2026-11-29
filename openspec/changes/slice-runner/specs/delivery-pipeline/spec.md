## ADDED Requirements

### Requirement: A slice records its shipping state
`/ship-change` SHALL write `openspec/changes/<id>/ship-state.md` after every wave and at every human gate, with Status, Wave, Gates (with commit sha), Open decisions and Last result, and SHALL resume from that file when it exists.

#### Scenario: Fresh session resumes
- **GIVEN** a slice whose `ship-state.md` says wave 2 of 5 is done
- **WHEN** a new session runs `/ship-change <id>`
- **THEN** it continues at wave 3 without redoing wave 2

### Requirement: The slice runner reports one line per slice
`scripts/run-slices.mjs --status <id>...` SHALL print one line per slice with its status, wave, open decisions and last result, and a "not started" line when no state file exists.

#### Scenario: Status of a started and an unstarted slice
- **GIVEN** slice s3 has a `ship-state.md` and s4 has none
- **WHEN** the status command runs for s3 and s4
- **THEN** it prints a line with s3's status and a line saying s4 is not started

### Requirement: The slice runner prepares an isolated checkout per slice
`scripts/run-slices.mjs <id>...` SHALL create a worktree at `<WBC_ROOT>\<id>` on branch `feat/<id>` when it does not exist, and print the command that starts the session there. It SHALL NOT start a session or push.

#### Scenario: Worktree prepared
- **WHEN** the runner is given a slice id with no worktree
- **THEN** the worktree and branch exist and the printed command is `cd "<dir>" && claude "/ship-change <id>"`
