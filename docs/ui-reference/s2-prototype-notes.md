# S2 prototype notes (behaviour reference only)

Source: the confidential prototype, reviewed read-only on 2026-11-29 at 1280 and 375 px. Own words; no prototype text, code or screenshots are kept here. Flow reviewed: Joel Reyes, referred, counter-offer.

## 1. Behaviour observed

**(a) Referred queue.** The loan officer's queue is a table of cases, each row with applicant, amount over tenor, stage chip, first referral trigger, grade and a time-left chip. Tabs split mine, team and unassigned, with a "pick" action. The approver gets a separate "waiting on you" table with an extra column holding the recommendation (counter-offer plus amount) and an override chip. KPI tiles sit above the table.

**(b) Referred case review.** In order: header (name, request, channel, config version), stage strip, one line naming the referral trigger, then two columns. Left: score with band scale and reason chips, the automated recommendation, rule results with pass/warn marks, bureau, relationship, checks. Right: the next-action card, documents, history. The reason for the referral is visible before any evidence.
- The score, reason codes, rules and bureau match AC-F2-06. Nothing shows the authority limit or the SLA until the case reaches the approver.

**(c) Approve and escalate.** The approver's action card repeats who recommended what, the override reason and rationale, and "your authority: PHP 1,000,000". Approve opens a confirmation that repeats amount, tenor and monthly repayment and says where the offer goes. Above the limit, Approve opens a block message and its only forward action is routing to a credit committee.
- Differs from AC-F2-13: our criteria say the case becomes Escalated with a history entry, with no committee in scope. Ours is right for S2; the committee is a prototype extra.
- The prototype also limits by risk grade (A to C). That is not in our criteria, so skip it.

**(d) Counter-offer.** The officer recommends in a modal: decision, amount, tenor, reason code, rationale. The AI recommendation (approve PHP 100,000 over 36 months) is quoted at the top. Joel's 120,000 differs from it, so a reason code is required, and the error appears inline. The amount is range-checked against product limits. After approval the offer is sent to the borrower's app and the case shows an acceptance action ("simulated"). Old and new terms are never shown side by side; the original request is only in the header.
- Differs from AC-F2-10: the prototype treats an amount change as the override. We define override as differing from the automated outcome (referral recommended as approve, decline or counter). Ours is right per the criteria.

**(e) Maker-checker and override.** The queue marks an override with a chip; the case says whether it is "below" or "above" a PHP 50,000 threshold, and above means the approver is the required second approval. The self-approval block is shown only for booking (the maker cannot check), and a segregation-of-duties list is a separate compliance screen.
- The prototype does not stop an approver approving her own recommendation. AC-F2-15 requires that; we are right.
- The PHP 50,000 threshold and the "return to analyst" action are not in our criteria.

**(f) History.** A reverse-chronological list on the right of the case: actor, sentence, time. It records submit, referral, assignment, recommendation with override reason, and approval. There is a separate "decision record" button.

**Phone.** At 375 px the page scrolled sideways (width 441). Do not copy.

## 2. Ideas to adopt

- Put the referral trigger in one line directly under the case header: it answers "why am I here" first.
- Show the person's role limit next to the primary action, as a fact ("Your limit PHP 1,000,000"), so a block is no surprise.
- Quote the recommender, decision and rationale in a boxed summary above the buttons, so the approver need not scroll to history.
- Repeat amount, tenor, monthly repayment (from core) and recipient in the approval confirmation.
- Queue rows carry the decisive fact (recommended amount and override chip) so the approver can triage without opening the case.
- Required reason code is validated inline, next to the field, with a plain sentence.
- Add the stage strip only if it stays one line; it makes "who acts now" obvious.
- Empty states say what is absent ("No recommendations waiting"), one line.
- Section density: the bureau, relationship and checks cards can collapse to one compact facts card.

## 3. Do not copy

- A hero score with scale, probability of default and model name: DESIGN.md wants one figure, and for the approver that is the amount.
- Eight-stage strip, KPI tiles on every queue, notification bell, "run simulation", config chips: clutter.
- Tonal primary button on a grey card; our primary is ink, 44 px.
- Credit committee, grade limits, restructuring, write-off tabs: out of scope.
- A modal for the whole recommendation form: on our phone width use a page or sheet.
- A solid red Decline beside Approve at equal weight; keep decline as an outline button.
- Horizontal overflow at 375 px; AC-F2-23 forbids it.

## 4. Proposed S2 screens

1. **Referral queue (officer).** Job: pick up cases. Rows: applicant, amount over tenor, trigger, SLA text, status chip. Primary: Open case.
2. **Case review with recommendation (officer).** Job: decide and recommend. Order: header with amount as the one figure; trigger line; two columns, left rules, score, reason codes, bureau, right the recommendation form (decision, amount, tenor, reason code and rationale when differing); history. Primary: Send recommendation. Confirmation repeats applicant, amount, tenor, override reason.
3. **Approver queue.** Rows add recommended terms, "Override" chip with its reason code, recommender name, limit headroom. Primary: Review.
4. **Approver case.** Top card: recommender, original request beside counter-offer (two small columns, changed values in gold ink), reason code, rationale, "limit PHP 1,000,000". Below: evidence. Primary: Approve; Decline secondary. Blocked state: an Escalated banner naming amount, limit and who now acts, plus a history entry. Confirmation repeats who, how much, how long, monthly.
5. **Offer and acceptance (ops).** Offer terms as the figure, status chip "Awaiting acceptance", button "Mark accepted" disabled with a reason until approval. After acceptance, the booking flow of F1.
6. **History panel** (shared). Every role, actor, time, override reason.

## 5. Open questions

- Is the override defined by outcome or by amount change (see (d))?
- Does Escalated end the case, or may a higher authority act in S2?
- Who sees the authority limit before approval, and can the officer see it?
- Does Return to officer exist as a path for the approver?
- Should the SLA show remaining time or just the target?
- Does the borrower-safe decline text need to be shown to the approver before confirming?
