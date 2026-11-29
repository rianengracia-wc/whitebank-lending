# Screens: s9b-decision-test-harness

Status: confirmed by the user (shaped with `/impeccable shape`)
Surface: one panel, "Test against past applications (simulated)", on the existing rule-set screen (`apps/backoffice/components/rulesets-screen.tsx`). No new page, no new nav entry. Mode: Operate. Visual authority: PRODUCT.md and DESIGN.md as they are; reuse `Button`, `Alert`, `Loading`, `StatusBadge`, `Disclosure` from `components/ui` and `@whitebank/ui`. No new tokens, no new colours.
Acceptance: AC-S9B-09. Contract: `RuleSetTestRunDto` (`packages/core/src/shared/rulesets.ts`). Route called: `POST /rulesets/{id}/test-run` (needs its proxy allow-list entry).

## Job and audience
The credit risk manager (maker, Celia) and the tenant administrator (checker, Leo) decide whether a rule-set change is safe. The checker opens an In review version and must see, before pressing Approve and publish or Reject, which past decisions would move and why. Success: the checker can say in one read how many applications change, which ones, and in which direction, and whether the change comes from the draft or from an older pinned version.

## Placement and sequence
- The panel sits inside the expanded Details of a version, directly under "Changes against the Published version" (the field diff) and above the edit form. The version row's actions (Submit, Approve and publish, Reject, Roll back) stay in the row header, so a checker who expands an In review version sees diff, then test result, with the approve and reject buttons in the same row above. Order of the story: what changed in fields, what that does to real decisions, then the decision.
- Available for every version status (Draft, In review, Published, Archived) to both rule-set roles. The screen already renders only for those roles; the API still decides.
- Not a form screen: one primary action, no fields, so the card-with-side-panel layout does not apply. The panel is a bordered section like the diff above it.

## Content and copy
- Heading: "Test against past applications". A "Simulated" badge sits beside it, and the helper line says: "Re-decides every past decision from its stored inputs with this version. Nothing is changed or sent to the bureau." The words simulated appear in the heading badge and in the result sentence.
- Action: one button, "Run test" (becomes "Run again" after a result). It is a safe read, so it needs no confirmation dialog. While running: the button is disabled and a `Loading` line says "Running the test".
- Summary sentence (first thing in a result): "Tested 12 past applications (simulated): 2 changed, 10 unchanged, 0 not run." The counts come from the summary and are never recomputed in the component.
- Outcome moves, one line each, plain words: "Auto-approved to Referred: 2 against the live version v2" and, when they differ, "Referred to Auto-approved: 1 against the stored decision". Outcome words use the existing status wording (Auto-approved, Referred, Declined). Nothing is invented: only counts the API returned.
- Differing applications, changed rows first (a sort in a pure function), then not-run rows. Each row shows: applicant name and application reference, its stored version, then two short lines: "Against the stored decision (v1): Auto-approved, score 720 to Referred, score 650. Reason codes added: RF_GREY_ZONE. Removed: AP_OK." and "Against the live version (v2): no difference." (or the same shape when there is one). Reason codes show with their code; staff text is not in the contract, so none is invented.
- Not-run rows: name, then "Could not be tested: the stored inputs are incomplete or cannot be evaluated." (the API reason, shown as given).
- A note under the result: "Results are not saved. Run again after you edit this draft." The result is dropped when the draft is saved, so a stale result is never shown against edited values.

## States and ranges
- Before a run: heading, helper, button. No empty table.
- Loading: `Loading` with a label.
- Result with differences: summary, move lines, rows (typical 0 to 12 in the seed, up to a few hundred in principle).
- No differences: "No differences. All 12 past applications decide the same under this version, against both the stored decisions and the live version." with the tested count.
- No decided applications at all: "There are no decided applications to test against yet."
- Not-run only or mixed: counted in the summary and listed after the changed rows.
- API error (403, 404, 500): the existing `Alert` with `errorMessage(e)`, a retry through the button, no partial result.
- Long lists: the row list scrolls with the page (no inner scroll area); rows stay one per applicant.

## Layout and responsiveness (375, 768, 1280, 1920, 2560 px)
- 375: the summary and move lines stack; each differing application is a card, with its two comparison lines stacked under the name; the button is full width and at least 44 px high. No horizontal scroll.
- 768 and up: the same cards in a tighter row, with the two comparison lines side by side (stored on the left, live on the right) under the applicant name.
- 1280 and up: rows are a table-like grid (applicant, stored version, against stored, against live) inside the existing content width. 1920 and 2560 keep the console's content max width; the panel does not stretch past it and does not leave a lone narrow column.
- Focus order: Run test, then the rows in reading order. Result changes announce via `role="status"` on the summary sentence. Colour never carries meaning alone: moves use words and arrows with a screen-reader text, as the diff above does.

## Structure and layers (web-conventions)
- Component: a `TestRunPanel` rendering only. Data: one mutation hook in `lib/queries.ts` and one resource in `lib/resources.ts`. Display decisions (sentence, move lines, row ordering, row text, empty and no-decided states) are pure functions in `lib/ruleset-test-model.ts` with unit tests. No `fetch` in components. The change-log line for the new `test_run` action is already added (`ran a test of`).

## Anti-goals
No charts, no export, no download, no filters or paging, no editing from the result, no new route or page, no comparison of two arbitrary versions, no storing of results, no extra confirm dialog.

## Open decisions
None. The one judgement call is placement: inside Details (under the diff) rather than a separate tab or page; it keeps the checker on the screen they already use and needs no navigation entry.
