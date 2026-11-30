# Screens: s9c holiday calendars

No new screen, no card, no new request beyond `GET /holiday-calendar`. Three existing places gain a few plain lines in the muted 14 px text they already use (restrained, banking-appropriate: say what was counted, decorate nothing). Layout rules and `docs/ui-checks/layout-check.md` still apply; the lines wrap inside their containers, so there is no new width and no horizontal scroll at 375 px.

## Case timer (`components/case/referral-review.tsx`, the evidence column)

Under the trigger sentence, which keeps its line `Target: 1 business day; 16 h of business time since referral.`, a short muted block of at most four lines, each its own line:

1. `Due Tue 1 Dec, 17:00` (24 business hours from referral, in the tenant time zone).
2. Only past the due time: `The due time has passed.` Words only: no alert role, no red banner, no disabled action, no status change (A35).
3. Only when days were skipped: `Not counted: Sat 28 Nov, Sun 29 Nov, Mon 30 Nov (Bonifacio Day)`.
4. `Simulated calendar` (the label every simulated source carries).

Without the calendar (request failed or pending) the block is absent and the old sentence shows, `Target: 1 business day; referred 3 days ago.`, with no alert.

## Queue row (`components/referrals/referral-queue.tsx`)

The existing two-line SLA cell keeps its place and width: line one `16 h of business time since referral` (the same string as the case, from the same function), line two `target 1 business day`. No due or not-counted text in the row: the row stays scannable and the case holds the detail. Without the calendar: `referred 3 days ago` as before.

## Turnaround note (`components/reports/reports-screen.tsx`)

One sentence at the start of the existing note under the turnaround table: `Business time: weekends and holidays are not counted (calendar v1). Simulated calendar.` The SLA sentence reads `within 1 business day`. No new section, no badge.
