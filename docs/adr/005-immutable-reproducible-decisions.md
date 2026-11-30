# ADR-005: Decision records are immutable and reproducible

Status: Accepted (2026-11-28)

## Context
Credit Risk needs every decision to be consistent, explainable and reproducible; 100% of decisions must be reproducible (LND-NFR-011, Mechanics 3.4, standard 3).

## Decision
- R1: Each automated decision creates one decision record holding the inputs snapshot, rule-set version, scorecard version, rule results, score, band, reason codes, outcome and the "simulated" label.
- R2: Decision records and case history are append-only. No endpoint, service method or repository method updates or deletes them; a database trigger also blocks update and delete (A15).
- R3: Human decisions (recommendation, approval, override) are separate rows that reference the decision record; they never modify it.
- R4: Rules and the scorecard are versioned. The version in force is pinned to the application at creation and copied into the decision record.
- R5: A replay test re-runs the stored inputs against the stored versions and must reproduce the same outcome and score.

## Alternatives considered
- Updating a single decision row as the case progresses: rejected, it loses what the system decided at the time.
- Event sourcing for all state: rejected, more machinery than the MVP needs; append-only tables give the audit property.

## Consequences
Any decision can be explained and re-run later. Cost: a changed outcome needs a new row, and the UI must read the latest human decision alongside the original record.

## Reconsider if
Tamper-evidence is required (hash chain, LND-CMP-010 full) or rule editing is built (LND-DEC-001).
