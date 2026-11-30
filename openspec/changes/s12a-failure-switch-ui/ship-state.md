Status: running
Wave: 3 of 4 (reviews done, UI check pending)
Gates: proposal APPROVE (second pass, after A40 and cross-origin fixes); wave 1 narrow gate (eslint, typecheck, server.test.ts 23 passed)
Open decisions: none
Last result: spec-review and code-review: no blocking findings; fixed allSettled for Clear, SIMULATOR_NAMES in the mock default, a one-element loop. 482 backoffice tests pass. Left as noted: a role 403 reads as demo mode off (API gives no distinguishing code); the double-press ref guard lives in the component (convention smell, tested). Next: layout check and real-API walkthrough under the heavy lock.
