---
name: code-review
description: Review the branch diff for conventions, architecture, security and project rules. Use after spec review and manual testing are clean.
---
# Code review

Diff: `git diff main...HEAD`. Cite the rule behind every finding.

- Conventions: TypeScript strict, ESLint clean, Conventional Commits
- Placement: code sits where AGENTS.md "Where to edit" says
- Decisions: nothing breaks an accepted rule in docs/adr/
- Security: input validated, access checked, no secrets in logs
- Errors: RFC 9457 problem+json bodies
- Tests: real assertions, nothing skipped or weakened
- Non-negotiables from AGENTS.md

Output: findings ranked most severe first, each with file:line,
the rule, and a suggested fix. Or "Clean."
