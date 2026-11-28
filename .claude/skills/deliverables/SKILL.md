---
name: deliverables
description: How to assemble the challenge deliverables (design notes, AI evidence, video, deployment) from the project docs. Use when writing design notes, the AI evidence, or preparing the submission.
---
# Deliverables

The submission is due Tue 1 Dec 2026, 12:00 noon, through the form named in the Mechanics doc. Do not change anything after the deadline. Give the WhiteBank and AI'm Ready teams access to every link.

## Design notes (4 to 6 pages or slides, excluding title and references)
Assemble from existing docs; do not write new analysis.
1. Problem and scope, users, success criteria, assumptions, explicit deferrals: `docs/PLAN.md`, `docs/assumptions.md`, `docs/ROADMAP.md`.
2. One referred-loan journey with testable acceptance criteria: `docs/acceptance/f2-referral.md`.
3. System view (UI, backend, data store, decision logic, simulated bureau and core): `docs/architecture.md` section 1.
4. Application lifecycle and data model: `docs/architecture.md` sections 2 and 3.
5. Security boundaries and where each check is enforced: `docs/architecture.md` section 4, ADR-003.
6. Three technical decisions, each with alternatives, rationale, trade-offs, risks and what would make us reconsider: pick three of ADR-002 to ADR-005.
7. Limitations and next steps: `docs/architecture.md` limitations, `docs/ROADMAP.md` post-MVP groups.

## AI evidence (one workflow diagram and up to 500 words, or a structured log)
Source: `docs/ai-evidence.md`. Cover the task and context given, one meaningful AI output that was reviewed, how it was verified (tests, inspection), a correction or rejection (or the verification done if none), what AI did versus what the human decided and owns, the tools used (Claude only) and material limitations.

## Video (up to 10 minutes) and deployment
Held until the target exists. Video: F1 from application to booking, F2 through review, approval and booking, one failure or safe-retry case, and the resulting decision record, loan account and case history.

Keep documents short; length earns no points.
