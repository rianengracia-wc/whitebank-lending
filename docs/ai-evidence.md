# AI-assisted development evidence

Log kept as we build; the submission's AI evidence (up to 500 words) is assembled from it. Tool: Claude only. One row per notable event: a meaningful AI output we reviewed, a correction, a rejection, or a risk check. The human decides and owns every item.

| Date | Slice | Task and context given | AI output reviewed | Verification | Correction, rejection or risk check | Human decision |
|---|---|---|---|---|---|---|
| 2026-11-28 | Plan | Product analyst agent given the PRD, Mechanics doc, Port Kit and the agreed slice plan | Roadmap assigning all 139 PRD requirements to phases; acceptance criteria for F1, F2, hardening | Script checked 139 unique ids against the PRD; read the criteria against the Mechanics doc | Four criteria promoted to Must because the Mechanics doc names them (tenor limit, case history, viewing outside role, clear status); agent had rewritten files without diffing | Accepted defaults A1 to A25; chose Must/Should split and the cut order |
| 2026-11-28 | S0 | Task 1.5: check the root TypeScript 7 pin against the toolchain, given the stack and design.md risk list | Registry check of peer ranges: typescript-eslint needs <6.1.0, ts-jest needs <7 | `pnpm view` peerDependencies, then `pnpm lint`, `test` and `build` green on all 6 workspaces after the change | Rejected the TypeScript 7 pin in package.json; pinned ~5.9.3. Also NestJS 12 and other latest majors exist on npm; stack stays Nest 11 | Chose to follow the Port Kit stack (TS 5, Nest 11) over latest |
