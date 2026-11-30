# Acceptance: API rate limiting and shell home link

Change: openspec/changes/api-rate-limiting. Simulated: nothing.

| ID | Criterion | Test |
|---|---|---|
| AC-RL-01 | A client over the per-IP limit gets 429 problem+json with a readable detail | apps/api/src/security/throttle.spec.ts |
| AC-RL-02 | The window resets and the client is served again | apps/api/src/security/throttle.spec.ts |
| AC-RL-03 | The eleventh sign-in for one username in 60 s is 429 | apps/api/src/security/throttle.spec.ts |
| AC-RL-04 | Another username from the same IP is not blocked | apps/api/src/security/throttle.spec.ts |
| AC-RL-05 | Defaults are 600 per 60000 ms; an invalid value fails start-up naming the setting | packages/core/src/config.spec.ts |
| AC-RL-06 | The shell logo and name link to the role's home | packages/ui/src/app-shell.test.tsx |
| AC-RL-07 | Without a home address the logo is plain text | packages/ui/src/app-shell.test.tsx |
