# Supervisor reports and the related-party referral (S10a)

Priority: Must = the slice does not ship without it; Should = cut first if time runs short.

Slice: S10a (a small cut of S10; the rest of S10 stays post-MVP). Source: PRD LND-RPT-001, LND-RPT-002, LND-RPT-003, LND-CMP-006, LND-DEC-006, LND-WF-003. Post-MVP, so there is no Mechanics (CH-n) reference.
Keys as in f1-auto-approve.md. All services SIMULATED. S/I/U = success / invalid input / unauthorized test required.
Reports are read-only, GET-only, on the staff console for the loan ops supervisor, over data that already exists (applications, decision records, case history). Nothing here changes AC-F1-*, AC-F2-* or AC-S3-* behavior.

## Origination funnel (LND-RPT-001)
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-RPT-01 | The funnel counts applications by product and for a date range: submitted, referred, approved (auto-approved or approved by an approver), declined, booked. Each count equals the number of applications whose history reached that stage. | LND-RPT-001 | S | Must |
| AC-RPT-02 | The date range is optional; a missing range means all time. A range with `to` before `from`, or a date that is not ISO, is rejected with 400 and a readable problem. | LND-RPT-001 | I | Must |
| AC-RPT-03 | With no applications in the range the funnel returns zero counts, not an error. | LND-RPT-001 | S | Should |

## Turnaround and SLA (LND-RPT-002)
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-RPT-04 | Turnaround is the median and the maximum time per stage (Referred to Recommended, Recommended to Approved, Offer accepted to Booked) and per user (the actor of the step that ends the stage), computed from case history timestamps. | LND-RPT-002 | S | Must |
| AC-RPT-05 | SLA compliance is reported for the referral stage only: the share of referrals decided within one business day (24 hours of business time, as A35 and S9c) and the number open past it. Stages without a target show turnaround and no SLA figure. | LND-RPT-002, LND-WF-003 | S, boundary at 24 h and 24 h + 1 s | Must |

## Decision mix and reason codes (LND-RPT-003)
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-RPT-06 | The decision mix counts decision records by outcome (auto-approved, auto-declined, referred) and counts overridden cases (a recommendation that differs from the automated outcome, AC-F2-10). | LND-RPT-003 | S | Must |
| AC-RPT-07 | Reason codes are counted by code, for declines and referrals, using the codes on the stored decision record. | LND-RPT-003 | S | Must |
| AC-RPT-08 | The mix and the funnel never expose a code or detail that Compliance alone may see: a sanctions-escalated case counts as a decline with the generic code, never KO_SANCTIONS (AC-S3-19). | LND-RPT-003, LND-CMP-005 | S | Must |

## Access (all reports)
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-RPT-09 | Only the loan ops supervisor can read the three reports; the loan officer, approver, loan ops, compliance and demo operator get 403, and no token gets 401. | LND-CMP-011 | U | Must |
| AC-RPT-10 | The report routes accept GET only; POST, PUT, PATCH and DELETE are rejected and nothing changes. | LND-RPT-001 | U | Should |
| AC-RPT-11 | The staff console shows one Reports screen for the supervisor with the three reports, a date range, a loading state, an empty state and an error state, usable at phone and desktop widths. | LND-RPT-001..003 | UI test at two widths | Should |

## Related-party referral (LND-CMP-006, LND-DEC-006)
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-CMP-01 | An applicant that the simulated KYC/AML result marks as a related party or insider is Referred with the primary trigger RF_RELATED_PARTY, even when the score and the amount alone would auto-approve. | LND-CMP-006, LND-DEC-006 | S | Must |
| AC-CMP-02 | A related-party applicant that fails a knockout, or scores under the decline threshold, is still Declined, not Referred. | LND-CMP-006 | S | Must |
| AC-CMP-03 | RF_RELATED_PARTY is ranked after RF_BUREAU_UNAVAILABLE and RF_KYC_UNAVAILABLE and before RF_THIN_FILE; it has staff text and borrower-safe text that mentions no relationship. | LND-DEC-007 | S | Must |
| AC-CMP-04 | The referred case is worked through the existing S2 referral flow with no new step; its decision record stores the trigger and is replayable. | LND-CMP-006, LND-NFR-011 | S | Must |
| AC-CMP-05 | The decision mix (AC-RPT-07) counts RF_RELATED_PARTY like any other code; the related-party count is the report's "with reporting" part of LND-CMP-006. | LND-CMP-006 | S | Should |
| AC-CMP-06 | Maria (F1), Joel (F2) and Ramon (F6) decide exactly as before: same outcome, score, reason codes and rule-set version. | F1, F2, F6 | S (the existing acceptance suites pass unchanged) | Must |

## Cut from this slice (explicit)
- By channel (LND-RPT-001): there is one channel, the staff console, so the funnel is by product only. "Started" equals "submitted": there are no drafts.
- By team (LND-RPT-002): no team model exists. SLA targets for stages other than referral (no PRD targets given).
- Special approval workflow for related parties (LND-CMP-006): the case goes through the normal S2 referral and authority limits. Related-party and insider registers (a managed list, ownership links) are not built; the simulated KYC/AML result carries the flag.
- Configurable trigger (LND-DEC-006): the trigger is code-owned like the unavailable codes (A42), not a rule-set v3 entry.
- LND-RPT-004 to 007 (portfolio, collections, scheduled exports, regulatory extracts), CSV or PDF export, charts beyond tables, caching, custom date presets.
