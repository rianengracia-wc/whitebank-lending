Status: waiting-human
Wave: 5 of 5
Gates: proposal APPROVE; waves.md approved; waves 1-4 narrow gates green; reviews round 1 (code-review none, rules-auditor PASS, spec-review one blocker fixed); UI gate passed with the product owner's choice to fix the P2 items first, done and re-checked live; final narrow gate since develop: eslint clean, typecheck 10 tasks, backoffice related 136
Open decisions: the PR draft (below) and the five retro proposals; the user pushes and opens the one PR
Last result: archived, develop merged (90affca), merged-tree narrow gate green; PR draft ready, nothing pushed

Retro proposals (for the user to approve or reject; nothing was edited in AGENTS.md, docs/adr, skills or agent files):
1. The design cited `ApplicantEntity.monthlyIncome` and the verifier confirmed it; the field is on `SimCustomerEntity` (found only in apply). Rule: a proposal or design that names an entity field must name the entity class opened for it, and the verifier checklist opens the class (extends "read it and name it" in AGENTS.md working process step 2).
2. The design missed a third reader of the decision's reason codes (`ApplicationsService.load` building the case's referral) until apply. Rule: when a change adds data next to an immutable record, `design.md` lists every reader of that record found by grep (`reasonCodes`, `RF_`), one line each.
3. A loose `sed` for module wiring put `IncomeVerificationModule` into `app.module.ts` twice. Rule: wiring edits in shared files use the Edit tool with an exact match, not `sed`.
4. A MODIFIED block that renames an existing scenario passes `openspec validate --strict` but would be refused at archive. Rule: `/openspec-propose` and the verifier check that every MODIFIED block keeps each existing scenario name verbatim (add scenarios, do not rename).
5. Agent worktrees live under `.claude/worktrees` of the other checkout, so vitest cannot start there and every UI agent reports "tests not run". Rule: UI agents are told up front to write tests and run lint and typecheck only (already in ship-change), and the plan lists the main-session vitest run as its own wave step (done here).
