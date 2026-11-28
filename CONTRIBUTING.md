# Contributing

GitHub's branch protection is not available on this private free-plan repo, so these rules are followed by convention and checked by tooling (the pre-push hook and CI). Agents never approve or merge; a human merges every PR.

## Branches
| Branch | Purpose |
|---|---|
| `main` | Releases. Updated only by a PR from `develop`. |
| `develop` | Default branch. Integration. Updated only by PRs. |
| `feat/<change-id>` | One OpenSpec change (a slice). Branch from `develop`. |
| `fix/<short-name>`, `chore/<short-name>`, `docs/<short-name>` | Smaller work. Branch from `develop`. |

Never push directly to `main` or `develop`. The pre-push hook blocks it (enabled by `pnpm install`, or run `git config core.hooksPath .githooks`). Override only on purpose: `ALLOW_PROTECTED_PUSH=1 git push`.

## Flow
1. Branch from `develop`.
2. Work per `AGENTS.md`: spec, propose, verify, apply, review. Use `/plan-change` then `/ship-change` for a slice.
3. Open a PR into `develop` using the PR template. CI must be green.
4. Merge by **squash**. Delete the branch.
5. Release: PR `develop` into `main`, merged with a **merge commit**.

## Commits and PR titles
Conventional Commits: `type(scope): summary`, for example `feat(auth): add lockout`. Types: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `ci`. The PR title uses the same format because the squash commit takes it. This project has no ticket keys.

## Before you open a PR
- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` pass.
- Every Scenario in the change has a test; docs change in the same PR.
- No secrets, tokens or personal data in code, logs or fixtures. The confidential briefing material stays outside the repo (see `AGENTS.md`).
