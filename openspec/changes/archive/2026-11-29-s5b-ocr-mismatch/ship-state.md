Status: waiting-human
Wave: 5 of 5
Gates: proposal APPROVE; waves.md approved; waves 1-4 narrow gates green; reviews round 1 (code-review none, rules-auditor PASS, spec-review one blocker fixed); UI gate passed with the product owner's choice to fix the P2 items first, done and re-checked live; final narrow gate since develop: eslint clean, typecheck 10 tasks, backoffice related 136
Open decisions: the PR draft (below) and the five retro proposals; the user pushes and opens the one PR
Last result: archived, develop merged (90affca), merged-tree narrow gate green; PR draft ready, nothing pushed

Retro proposals (generic rules, approved and applied at the user's request: AGENTS.md step 2 and the nestjs-conventions skill; docs/adr and agent files untouched). Dropped: the spec-delta scenario-name rule (it belongs to the third-party openspec-propose skill, not ours) and the worktree-vitest note (already in ship-change).
1. AGENTS.md, working process step 2: a design lists the readers of the data it touches. Before it cites a field, table or record it opens the class or schema it comes from; when data is added beside an immutable record, it greps every reader of that record and lists each in design.md.
2. nestjs-conventions skill: edits to shared wiring files (module lists, config) are exact edits, never pattern-based bulk replacements.
