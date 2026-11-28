# AI-assisted development evidence

Log kept as we build; the submission's AI evidence (up to 500 words) is assembled from it. Tool: Claude only. One row per notable event: a meaningful AI output we reviewed, a correction, a rejection, or a risk check. The human decides and owns every item.

| Date | Slice | Task and context given | AI output reviewed | Verification | Correction, rejection or risk check | Human decision |
|---|---|---|---|---|---|---|
| 2026-11-28 | Plan | Product analyst agent given the PRD, Mechanics doc, Port Kit and the agreed slice plan | Roadmap assigning all 139 PRD requirements to phases; acceptance criteria for F1, F2, hardening | Script checked 139 unique ids against the PRD; read the criteria against the Mechanics doc | Four criteria promoted to Must because the Mechanics doc names them (tenor limit, case history, viewing outside role, clear status); agent had rewritten files without diffing | Accepted defaults A1 to A25; chose Must/Should split and the cut order |
