# AI-assisted development and verification evidence

## Task and context
Claude Code (Claude models) was the only AI tool. It drafted OpenSpec proposals from the PRD, the Mechanics document and our ADRs; fresh subagents built each slice in parallel git worktrees; other fresh agents reviewed. Every slice started from a spec, tasks and acceptance criteria ([AGENTS.md](../../AGENTS.md)). The full log is in [docs/ai-evidence.md](../ai-evidence.md).

```mermaid
flowchart LR
  A[Spec and criteria] --> B[Verifier agent]
  B --> C[Wave plan, my approval]
  C --> D[Agents build, tests from criteria]
  D --> E[Gate]
  E --> F[Fresh-agent reviews]
  F --> G[Real-API walkthrough]
  G --> H[My PR, CI]
  F -->|blocking| D
```

## AI output reviewed
The S3 failure handling ([ADR-006](../adr/006-failure-handling-and-safe-retry.md)): a retry helper with a per-call timeout around the bureau, KYC and core calls, plus the booking-failure and safe-retry path. Claude proposed a 50 ms timeout for fast tests.

## Verification
- Tests caught it: two older S1 and S2 tests failed, because healthy simulated bookings were abandoned mid-write (a partial 28-row schedule, a duplicate result). I traced the failures to the timeout racing a slow-but-alive core call.
- An independent test-engineer agent wrote 91 S3 tests from the acceptance criteria only, never reading the implementation.
- Fresh-agent reviews (spec, rules audit, code) per slice, each finding checked against the code before fixing.
- A real-API walkthrough as every role with the Playwright MCP, at five screen widths.

## Correction or rejection
- Timeout raised to 500 ms. The remaining limit (a timeout does not cancel running work) is in the architecture doc.
- S0: the TypeScript 7 pin was rejected. typescript-eslint and ts-jest need an older version, so I pinned ~5.9.3 and re-ran everything.
- S2: the proposal-verifier agent rejected our proposal twice (approval limit not pinned to the application's rule-set version, ADR-003 R3; tenant config readable without login, ADR-003 R1). I checked each citation against the ADR text, then had the proposal rewritten before any code.
- Walkthroughs found what mocked tests could not: a case view dead for every role, a proxy allow-list regression, a 375 px overflow. Fixed, with tests.
- Parallel agents shared one database and the gate passed only by luck; tests now run one task at a time.
- Later: a code review caught an environment label overlapping the user panel; retro rules entered AGENTS.md only when I approved them; CI dry-runs migrations and seeders before deploy.

## What AI did, what I decided
AI drafted, built, tested and reviewed. I approved each wave plan, decided what to fix or carry over, set scope (tenant theming into the MVP; our own UI, not a copy of the prototype), and own every merged change. Agent reports were sometimes wrong (a mis-cited requirement id, a mis-tagged criterion), so I checked them against the files.

## Tools
Claude Code with Claude models only; its subagents (test-engineer, proposal-verifier, rules-auditor), the Playwright MCP and the impeccable design skill.

## Limitations
The bureau, KYC and core are simulated, so nothing was proven against real providers. Mocked UI tests miss integration faults; there is no browser end-to-end suite. Reviewers from the same model family share blind spots; the human checks and the independent tests are the safeguard.
