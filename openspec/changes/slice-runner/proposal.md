# Proposal

Ticket: none. Process tooling, no PRD requirement.

## Why

One `/ship-change` session carries a whole slice: its context fills, is compacted, and the main session is the bottleneck. Independent slices wait for each other for no technical reason.

## What Changes

- `/ship-change` stays the engine for one slice and writes `ship-state.md` after every wave, so a fresh session resumes from the file.
- `scripts/run-slices.mjs` creates one worktree (`C:\wbc\<id>`) and branch (`feat/<id>`) per slice and prints the command that starts its session; `--status` prints one line per slice from `ship-state.md`.
- `/run-slices` is the name of that wrapper; in this change it is the script plus the rules in design.md. A slash command file is not added yet.
- Out of scope: see design.md section 6.

## Capabilities

### Modified Capabilities
- `delivery-pipeline`: slice state is recorded in a file and the slice runner reports it.

## Impact

`.claude/commands/ship-change.md` (additive), `scripts/run-slices.mjs` and its test. No app code, no AGENTS.md or ADR edit.
