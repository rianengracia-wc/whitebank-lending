## 1. Contract first

- [x] 1.1 Define in `scripts/check-deliverables.mjs` the pure function `checkDeliverables({ evidence, notes, exists })` returning an array of problem strings (empty = pass); `evidence` and `notes` are `{ path, text }`, `exists(relPath)` resolves links.
- [x] 1.2 Fix the heading keywords for the seven note parts and the evidence topics (task, output reviewed, verification, correction, human versus AI, tool, limitations) as constants at the top of the script.

## 2. Check script and tests

- [x] 2.1 Implement word counting (title line removed, Markdown punctuation not counted), the 500-word evidence limit, the 3,000-word notes body limit with the `## References` section excluded, the seven-part and evidence-topic heading checks, exactly three `###` decisions under part 6, a Mermaid block under part 3 and under part 4 (blocks not counted in words), the 1,500-word floor, and relative-link resolution (assumption A2).
- [x] 2.2 Add a thin CLI: reads `docs/submission/*.md`, prints problems with file names, exits 1 on any.
- [x] 2.3 `scripts/check-deliverables.test.mjs`, one `node:test` per Scenario, named with the requirement: evidence within limit; over limit (501); missing topic; notes within budget; under the 1,500 floor; over budget with References not counted; missing part; two decisions; both diagrams present; lifecycle diagram missing; broken link.
- [x] 2.4 Run `node --test "scripts/*.test.mjs"` (the CI step) and confirm all pass.

## 3. Evidence

- [x] 3.1 Write `docs/submission/ai-evidence.md` (at most 500 words) from `docs/ai-evidence.md` rows: S0 TypeScript pin rejection, S2 and S3 verifier REJECTs, S3 50 ms timeout, S1 and S3 walkthroughs that mocked tests missed, S1 shared-database gate; cover all required topics; no invented events.
- [x] 3.2 Check each stated fact against its source row and the code or test it names; fix the source log if a fact is wrong.

## 4. Design notes

- [x] 4.1 Write `docs/submission/design-notes.md` parts 1 and 2 from PLAN.md, assumptions.md, ROADMAP.md and f2-referral.md (Must criteria only).
- [x] 4.2 Parts 3 to 5 from architecture.md sections 1 to 4 and ADR-003; verify each named component, table and route against the code. Part 3: Mermaid component diagram, simulated parts marked. Part 4: Mermaid state diagram of the lifecycle plus the decision record and loan account creation points. Part 5: a table of each check and where it is enforced.
- [x] 4.3 Part 6 with ADR-002, ADR-004, ADR-005: alternatives, rationale, trade-offs, risks, reconsider-if, taken from the ADR text.
- [x] 4.4 Part 7 from architecture.md limitations and ROADMAP post-MVP groups; name simulated services and the held items (deployment, video, e2e).
- [x] 4.5 `## References` list of the docs, ADRs, specs and acceptance files used.
- [x] 4.6 Run `node scripts/check-deliverables.mjs`; keep the body under 2,700 words (design decision 2).

## 5. Docs and wrap-up


- [x] 5.1 Update `docs/STATUS.md`: S4 design notes and AI evidence rows to Done with links; e2e, video, deployment stay as they are.
- [x] 5.2 Add the S4 evidence rows to `docs/ai-evidence.md` (this change's own AI use: verifier outcome, check findings).
- [x] 5.3 Verified by inspection, not by an automated test (content judgments, no script can decide them). Compare the notes against STATUS.md for any claim of an unfinished item (Scenario "No claim of an unfinished item"); read the limitations part for the simulated and held statements (Scenario "Simulated and held items are stated").
- [x] 5.4 `/spec-review`, one rendered read of both files, `/code-review` on the script, then the PR (Conventional Commit title, e.g. `docs(submission): design notes and AI evidence`).
