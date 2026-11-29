## Context

S0 to S3 are built; every fact the notes need already sits in docs/. The `deliverables` skill fixes the structure (seven parts for the notes; evidence topics) and says "assemble, do not write new analysis". The Mechanics doc is at `C:/Users/User/Desktop/work/whitecloak/project-challenge/references/`, read by absolute path. Read on 2026-11-29: notes are 4 to 6 pages "excluding title and references" with seven minimum parts, including a component diagram and a state diagram or data model; evidence is up to 500 words with an optional single workflow diagram ("or an equivalent structured evidence log"); all deliverables are submitted as links through the Google Form, and both teams must have access.

Sources, and what they give:
- Part 1: docs/PLAN.md, docs/assumptions.md, docs/ROADMAP.md.
- Part 2: docs/acceptance/f2-referral.md (one journey, its Must criteria).
- Parts 3 to 5: docs/architecture.md sections 1 to 4, ADR-003.
- Part 6: ADRs have Alternatives, Consequences and Reconsider-if sections, so each decision maps straight across.
- Part 7: architecture.md "Known technical limitations", ROADMAP post-MVP groups, STATUS held rows.
- Evidence: docs/ai-evidence.md (1,860 words, 17 rows).

## Goals / Non-Goals

**Goals:** two short files a reviewer reads in 15 minutes; limits enforced by a test rather than by eye; every claim traceable to a doc or spec.

**Non-Goals:** new analysis, new diagrams drawn from scratch beyond one workflow diagram for the evidence if it fits the budget, PDF export (done by hand at submission if the form asks), e2e tests, deployment, video.

## Decisions

1. **Location `docs/submission/`, working docs untouched.** The full log stays in `docs/ai-evidence.md`; the submission copy is a condensation. Alternative: edit the log in place. Rejected: the log is the source and keeps growing; the 500-word file must be stable.
2. **Page limit as a word budget.** 6 pages at about 500 words is 3,000 words in the body, tables included, title, References and Mermaid blocks excluded; floor of 1,500 words for the 4-page minimum. Diagrams take page space, so aim for about 2,400 words with two diagrams. Measured on 2026-11-29 (Markdown to HTML to PDF in headless Chrome, A4, body without title and References, diagrams inlined as SVG): 1,789 words gave 6 pages at 11 pt with 18 to 20 mm margins, and 7 with 25 mm margins or 12 pt text, because the tall lifecycle diagram cannot split across pages. Capping that diagram at 160 mm tall gives 6 in all those settings. The lifecycle diagram keeps the Offer accepted state and the terminal Escalated state because the status vocabulary (A17) and A33 require them, which costs about a page against a shorter drawing. The word proxy is loose and the page count is renderer-dependent. If the form wants a PDF, export with 11 pt and 18 mm margins, cap the diagram height and recount. Alternative: render to PDF and count pages. Rejected: needs a renderer dependency; the form's exact format is unknown. Risk: tables and a diagram take more space than their words; mitigation: keep the body under 2,700 words and look at a rendered preview once at the end.
3. **Three decisions for part 6: ADR-002 (simulated services behind ports), ADR-004 (idempotent booking), ADR-005 (immutable reproducible decisions).** ADR-003 is already the spine of part 5, ADR-006 builds on ADR-004. Alternative: ADR-003 in part 6 too. Rejected: duplicates part 5.
4. **Evidence structure.** Six short headed sections matching the required topics, built from five rows of the log that cover different topics: the TypeScript pin rejection (S0 row 2), the verifier REJECTs on S2 and S3 (S2/S3 proposal rows), the 50 ms timeout (S3), the walkthrough finds that mocked tests missed (S1/S3), and the parallel agents sharing one database (S1). No diagram: the Mechanics doc allows "an equivalent structured evidence log", and 500 words is tight.
5. **A checker script, `scripts/check-deliverables.mjs`, in the style of `ci-scope.mjs`.** Pure function `checkDeliverables({ evidence, notes, exists })` returning a list of problems, plus a thin CLI. Run by the existing `node --test "scripts/*.test.mjs"` step in CI. Alternative: no check. Rejected: AGENTS.md says every Scenario gets a test, and a limit breach after the deadline cannot be fixed.
6. **Heading-based structure checks.** Topics and parts are found by heading keywords, not by prose. This catches omission, not quality; quality is the reviewer's job (spec-review, manual read).

## Risks / Trade-offs

- [CI runs the checker's unit tests but not the checker on the real files] → known gap: adding the run to `.github/workflows/ci.yml` is a root-owned edit, left to the owner; until then run `node scripts/check-deliverables.mjs` by hand before submitting.

- [The notes drift from the code] → built from architecture.md, which S3 updated; STATUS rows are cross-checked and any wrong fact is fixed in the source doc in the same PR.
- [Word proxy mismatches the form's page count] → budget set 10% under the limit; one rendered check.
- [A gap in an ADR makes part 6 need new analysis] → none found for ADR-002, 004, 005; if one appears while writing, record it as a spec gap rather than inventing text.
- [Evidence reads as a log, not a story] → five rows only, each tied to a required topic.
- [Dependency on held items] → deployment and video are listed as held in part 7, never claimed.

## Assumptions

- A1: Markdown files in the repo, submitted as links, are an acceptable form (the form takes links). Mermaid renders on GitHub. The repo must be readable by the WhiteBank and AI'm Ready teams; if it is private, access is granted before the deadline (a submission step, not code). A PDF export is the fallback if rendering is a concern.
- A2: Counting words excludes Markdown markup characters (`#`, `|`, `-`, backticks) that are not words.
- A3: Evidence and notes need no personal data or secrets; names of seeded personas are fictional.

## Worth adding later

PDF export script; page count from a real render; e2e Playwright for F1 and F2 (separate change); video script from the F1, F2 and S3 acceptance files once the target exists.

## Open Questions

- Is the repo private, and who grants the two teams access? Needed before Tuesday 12:00; not part of this change's code.
