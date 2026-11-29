# Screen briefs: s2-f2-joel

Status: confirmed by the product owner (task 6.0).
Mode: Operate (staff console), web only, 375 px to 2560 px. Visual authority: `DESIGN.md` (Ledger Desk) and `PRODUCT.md`; behaviour: the specs in this change, `docs/acceptance/f2-referral.md`, and the UX notes in `docs/ui-reference/s2-prototype-notes.md` (ideas adopted, no screen copied).
Decided with the product owner: the recommendation form lives on the case page in a card; the approver's case shows the decision summary first with the evidence collapsed.

## Rules for all six screens

- Content goes in the shell's content column (fluid to 1600 px, then centred); no screen sets its own width. A header and its content share one width. Lists fill the column; a case uses two columns from `xl`.
- One large figure per screen, and it is the amount being decided. Amounts and dates use tabular numerals and the shared formatters (`useFormat()`), never a hard-coded currency.
- A status is words plus tone plus dot. The referral trigger, the override and the Escalated state are words first.
- Every control is 44 px, shows a pointer cursor, and has hover, focus (amber ring) and disabled states. Dropdowns use the shared `Select`.
- Every confirmation repeats who, how much and how long. A destructive or irreversible step says so in plain words.
- Loading is a skeleton with a status label; an empty state says what is absent in one line and, where there is one, the next step; an error shows the problem, the way out and a Try again button.
- Logic lives in pure functions in `lib/` (`referral-model.ts` and the form schema), data in `lib/queries.ts` hooks, calls in `lib/resources.ts`; components only render. Each screen has tests with typed fixtures and passes `docs/ui-checks/layout-check.md`.
- Phone (375 px): one column, actions at the bottom of their card, no horizontal scroll; tables scroll inside their own container.

## 1. Referral queue (loan officer)

- **Job and role:** the officer sees which referred cases need a recommendation and opens one. Route `/referrals`, nav entry "Referrals". Calls `GET /queues/referral`.
- **Elements, in order:** page header (title, count "3 referred cases"); a list of rows. Each row: initials and applicant name with the short reference, amount (the row's figure, tabular) over tenor, the primary trigger in words ("Thin credit file"), the status chip (Referred), time since referral ("referred 3 h ago") and the SLA target ("target 1 business day"). The whole row opens the case.
- **States:** loading skeleton; empty "No referred cases. New referrals appear here."; error with Try again.
- **Primary action:** open the case (the row). No other actions.
- **Accessibility:** a list of links, one per case, with the trigger and amount in its accessible name; the page title "Referrals".
- **AC ids:** AC-F2-04, AC-F2-22 (SLA text).

## 2. Referred case review with the recommendation form (loan officer)

- **Job and role:** understand why the case was referred, then record one recommendation. Route `/applications/:id` (the existing case page gains role-aware sections). Calls the case reads plus `GET /override-reasons` and `POST /applications/:id/recommendation`.
- **Elements, in order (desktop `xl`: two columns):** header (name, status chip "Referred"), reference line, the amount as the figure, then a **trigger line** in one sentence ("Referred because the credit file is thin, and the amount is above the automatic limit") with the SLA target and elapsed time as information. Left column: applicant facts (age, income, employment), the rule results as pass or fail rows, the score with its grade and the reason codes in staff words, the bureau summary (file type, obligations, delinquencies, history years). Right column: the **Recommendation card**: a three-option choice (Approve, Counter-offer, Decline); when Counter-offer is chosen, amount and tenor fields with the product limits as hints; a reason (shared `Select` of the override reasons); a rationale (textarea, at least 10 characters, with a live count); then **Send recommendation** (primary) and Cancel. On phones the card follows the evidence.
- **Confirmation:** "Send this recommendation?" repeating the applicant, the terms ("PHP 120,000.00 over 36 months", against the request "PHP 200,000.00 over 36 months"), the reason code and "The approver will decide. You cannot change a recommendation once it is sent."
- **States:** a validation error appears beside its field (the API's message), the entered values are kept; a 409 (the case was already recommended) shows a plain message with a link to the case; after success the card becomes a read-only summary (who, when, decision, terms, reason, rationale) and the status chip reads Recommended with "Waiting for the approver".
- **Accessibility:** the choice is a radio group with a legend; errors are linked with `aria-describedby`; the confirmation is an alert dialog; focus returns to the summary after sending.
- **AC ids:** AC-F2-06, AC-F2-08, AC-F2-09, AC-F2-10, AC-F2-22.

## 3. Approver queue

- **Job and role:** the approver triages recommended cases and opens one. Route `/approvals`, her landing page, nav entry "Approvals". Calls `GET /queues/approval`.
- **Elements, in order:** page header with the count and her limit as a fact ("Your limit PHP 1,000,000.00"); a list of rows. Each row: applicant and reference, the recommended terms (the figure: "PHP 120,000.00 over 36 months", with "requested PHP 200,000.00" as small muted text), the **Override** chip with its reason code, the recommender, the limit headroom ("PHP 880,000.00 of headroom"), and the status chip (Recommended, Escalated or Approved). A row above her limit says so in words ("Above your limit").
- **States:** loading, empty ("No recommendations are waiting for you."), error with Try again.
- **Primary action:** open the case.
- **AC ids:** AC-F2-24, AC-F2-07 (her list only).

## 4. Approver case (the decision)

- **Job and role:** decide a recommended case within her limit. Route `/applications/:id`. Calls the case reads, `GET /applications/:id/recommendation`, `POST /applications/:id/approval` and `POST /applications/:id/decline`.
- **Elements, in order (the decision summary first):** header (name, status chip), reference, then one **decision card**: "Recommended by Paolo Tan" with the recommendation (decision, reason code and its words, the rationale in full); the **terms comparison**, two columns, "Requested" and "Counter-offer" (amount, tenor, rate), with the changed values in gold ink and a plain note of the change ("PHP 80,000.00 less than requested"); her limit as a fact ("Your limit PHP 1,000,000.00; this case uses PHP 120,000.00"); then the buttons: **Approve** (primary) and **Decline** (outline, secondary). Below, collapsed by default: Applicant and bureau, Rules and score, History.
- **Confirmations:** Approve: "Approve this offer?" repeating the applicant, the amount, the tenor and the rate, and "This sets the offer. The loan officer then marks it accepted." (No monthly repayment is shown: schedules come only from the core at booking, ADR-001.) Decline: a dialog asking for a reason (shared `Select`) and a rationale, repeating the applicant and amount, and "The decline is recorded with its reason and cannot be undone."
- **Blocked and Escalated state (amount above her limit):** the 403 message names the limit; the case page then shows an **Escalated banner**: "Escalated: PHP 1,000,100.00 is above your limit of PHP 1,000,000.00. It now waits for a higher authority." with the history entry, and Approve is gone. An escalated case offers no action to her.
- **Other refusals:** no recommendation or her own recommendation: a plain message, no buttons.
- **Accessibility:** the comparison is a table or a description list with headers (not colour alone: the changed values also read "changed"); the banner is `role="alert"` once; focus moves to the banner or the new status after a decision.
- **AC ids:** AC-F2-12, AC-F2-13, AC-F2-15, AC-F2-16, AC-F2-17, AC-F2-24.

## 5. Offer and acceptance (counter-offer)

- **Job and role:** after approval, show the offer and let the loan officer mark it accepted. It is a card on the case page (the existing Offer card extended). Calls `POST /applications/:id/accept-offer`.
- **Elements, in order:** the Offer card shows the offered amount as the figure with tenor and rate; for a counter-offer the "Requested" terms sit beside it, changed values marked. Before approval the card says "The offer is not available until the approver approves it" and **Mark accepted** is not offered (the reason is shown, not a disabled button without explanation). After approval the officer sees **Mark accepted** (primary); the confirmation repeats the applicant, the offered terms and "This records the offer as accepted for the borrower (simulated e-signature)." Afterwards the card shows who accepted and when, with the Simulated label, and the status chip reads Offer accepted.
- **Accessibility:** the unavailable state is text, not a disabled control alone.
- **AC ids:** AC-F2-18.

## 6. History panel (shared)

- **Job and role:** every role that may see the case reads what happened, who did it and when. It replaces the History section on the case page.
- **Elements, in order:** a timeline, newest last (or first, consistently with the rest of the app, one choice for all roles): each entry has the time (tabular), the actor and role in words ("Paolo Tan, loan officer", "System"), and a sentence ("Recommended a counter-offer of PHP 120,000.00 over 36 months"). The recommendation entry carries the reason and the rationale (collapsed beyond two lines); the escalation entry carries the amount and the limit; a system entry carries the Simulated label.
- **States:** loading; if the history fails to load the rest of the case still shows, with a Try again line in the panel.
- **Accessibility:** an ordered list with `<time>` elements; no information in colour alone.
- **AC ids:** AC-F2-21.

## Navigation and landing

The loan officer sees Applications, Referrals and New application; the approver sees Approvals (her landing page); loan ops and the supervisor see the Booking queue. Each entry uses the shared navigation list; the proxy allow-list entry for every route a screen calls already exists (wave 1).

## Data the screens need that wave 1 did not freeze

The case review needs the applicant data and the bureau summary from the decision record's stored inputs (AC-F2-06). `DecisionDto` gains an `inputs` summary (applicant name, age at the decision date, monthly income, employment years, bureau file type, monthly obligations, delinquencies in 12 months, credit history years, existing default, KYC cleared as a yes or no); the borrower-safe view never includes it. Agent B adds it.
