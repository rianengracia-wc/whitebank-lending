# Demo script

For the video (10 minutes at most) and as the base of Demo Day. What the Mechanics require on screen: F1 (auto-approved, application to booking), F2 (referred, review, approval, booking), one failure or safe-retry case, and the resulting decision record, loan account and case history. Nothing else is required; do not add more.

Every user signs in with password `Demo#2026`: on the sign-in screen pick the role from the dropdown, then type the password. Simulated parts (bureau, KYC/AML, core, e-signature) are labelled "Simulated" on screen; say so once at the start.

## Before recording
1. Wake the API: open `<API URL>/health` until it answers `{"status":"ok","database":"up"}` (a free Render service sleeps after about 15 minutes idle).
2. Run `WEB_URL=<console URL> API_URL=<API URL> node scripts/smoke.mjs`. Every line should start with `ok`. It creates its own applications (Maria and Joel end Booked), so rehearse on a throwaway database if you want clean cases, and expect the demo to add more.
3. `DEMO_MODE` must be `true` on Render (it is in `render.yaml`); otherwise the Demo page buttons answer 403.
4. Have two browser windows or profiles so you can switch users quickly. The failure switches are buttons on the Demo page (signed in as `demo`).
5. Rehearse the whole run once, including section 4. A switch lives in the API's memory and resets when the API restarts or sleeps.

## 1. Opening (30 sec)
Say: "WhiteBank Lending takes a personal loan from application to a booked loan. Staff roles are enforced in the API, decisions are recorded so they can be reproduced, and booking cannot happen twice. The bureau and core banking are simulated and labelled as such."

## 2. F1, Maria: auto-approved, then booked (3 min)
| Who | Screen | Do | Say |
|---|---|---|---|
| paolo (loan officer) | Applications, New application | Applicant Maria Santos, product Personal loan, amount 150000, tenor 24, tick the consents, Submit application, confirm | "Amount and tenor are validated against the product limits, in the API as well as the form." |
| paolo | Case page | Read the outcome | "Auto-approved: score 742, band A, reason codes, rule results. This decision record is stored with its inputs and rule-set version and never changes." |
| paolo | Case page | Accept offer, confirm | "A simulated e-signature on the borrower's behalf." |
| marco (loan ops) | Booking | Open Maria, Prepare booking, confirm | "Loan ops prepares. No loan account exists yet." |
| ella (supervisor) | Booking | Open Maria, Approve booking, confirm | "A different person approves: maker-checker. Loan ops prepares and a different role approves. The same-user refusal is kept as a backstop and shown by an API test (AC-F1-21), not by a button: the supervisor has no Prepare booking button." |
| ella | Case page | Show the result | Status Booked. Show the loan account, the 24-row schedule and the history (who, what, when). "The schedule totals principal plus interest to the centavo; money is decimal, never float." |

## 3. F2, Joel: referred, reviewed, approved, booked (3 min)
| Who | Screen | Do | Say |
|---|---|---|---|
| paolo | New application | Joel Reyes, Personal loan, amount 200000, tenor 36, consents, Submit | "A thin file does not decline; it refers." |
| paolo | Referrals, Joel | Read the review | Score 612, trigger "thin file", bureau summary, reason codes. |
| paolo | Case page | Recommend counter-offer: 120000 over 36 months, choose a reason, write a rationale, Send recommendation | "An override of the automated outcome needs a recorded reason." |
| rina (approver, limit PHP 1,000,000) | Approvals, Joel | Approve, confirm | "Within her authority limit." |
| paolo | Case page | Accept offer | The offer is the counter-offer, not the original request. |
| marco, then ella | Booking | Prepare booking, then Approve booking | The booked account matches PHP 120,000 over 36 months. |
| ella | Case page | Show the history | The override reason, the approval and every step by role and time. |
Optional, 30 sec: sign in as carlos (limit PHP 100,000), open a case above his limit and show it blocked and **Escalated**. Skip it if you are over time.

## 4. Failure and safe retry (2 min)
Use a third approved case (a new application for Maria, accepted and prepared by marco). Keep ella's Approve booking ready.

1. Sign in as `demo` (the Demo operator) and open the Demo page. Press **Make the next booking fail**. The Core box shows "Outage, 3 calls left" and the line above says "Armed: Core (Outage, 3 calls left)." Say: "The simulated core is down for the next three calls, which is every attempt the booking makes." (If the page says demo mode is off, the environment has `DEMO_MODE` false: stop and fix it before recording.)
2. ella clicks Approve booking. The case becomes **Booking failed**, with the reason. Say: "No loan account, schedule or disbursement was created. The approval and the idempotency key are kept."
3. marco opens Booking failed (queue) and the case, clicks Retry booking, confirms. Status Booked, one account.
4. Say: "The retry reuses the stored key. A second click, or a replay, returns the same result; the key is unique in the database and the booking runs in one locked transaction."
5. If time: on the Demo page press **Make the next bureau check fail**, then a new application goes to **Referred** ("a bureau outage never declines or auto-approves"). The switch clears itself after that check; **Clear all failures** puts everything back.
If the retry is refused or the case does not fail, check that the Demo page said "Armed: Core" before ella approved (the switch clears itself after one booking, so pressing the button once arms exactly one failed booking) and rehearse again; do not improvise on camera.

## 5. Close (1 min)
Say: "Simulated: bureau, KYC/AML, core, e-signature. Real: roles, decisions, maker-checker, authority limits, history, idempotent booking. Deployed on Render and Vercel. Known limits are in the design notes: the simulator switches live in one process, idempotency assumes one Postgres, the scorecard is a points table." Mention in one sentence that extra staff-side features exist (documents, consent, rule-set publishing, collections, reports) and are not shown.

Captions: `docs/video/captions.txt` holds `seconds | text` per line; after recording change only the seconds, run `node scripts/make-srt.mjs`, then burn in with the ffmpeg command in the header of that script.

## Demo Day (20 minutes)
- 0 to 5: Joel, application to booking, ending on the decision record, loan account and case history.
- 5 to 12: trace one behavior through the UI, the API validation, the database and the tests. Choose one and prepare it:
  - Authority limit: rina against carlos; `ApprovalsService` checks the limit inside the transaction, read from the rule set pinned to the application; the boundary test at limit and limit plus 0.01 (AC-F2-12 to 14).
  - Duplicate booking: the client key, the unique constraint on tenant and key and on application id, the row lock, the replay test and the concurrent-request test (ADR-004).
- 12 to 14: limitations (`docs/architecture.md`, Known technical limitations) and what still needs validating: the smoke test on the live URLs, a browser end-to-end suite, real provider behavior.
- 14 to 20: questions on AI use, debugging and alternatives. Be ready to say which parts you checked yourself and where an agent was wrong (`docs/ai-evidence.md`).
