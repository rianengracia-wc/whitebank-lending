# Collections performance report (S10c)

Priority: Must = the slice does not ship without it; Should = cut first if time runs short.

Slice: S10c. Source: PRD LND-RPT-005 (contact rate, promise-kept rate, cure rate, recovery), LND-CMP-011, LND-IH-007. Post-MVP, so there is no Mechanics (CH-n) reference.
Keys as in f1-auto-approve.md. S/I/U = success / invalid input / unauthorized test required. AC ids use the RPT5 prefix (AC-S10C-nn is not used; the report extends the s10a reports, whose ids are AC-RPT-01 to 11).
The report is read-only, GET-only, on the Reports screen of the staff console for the loan ops supervisor, over the collections data that already exists (S8a: `collection_cases`, `collection_contacts`, `collection_promises`). Nothing here changes AC-F1-*, AC-F2-*, AC-S3-*, AC-RPT-* or AC-S8A-* behaviour.
All collections data is SIMULATED (LND-IH-007, S8a): the response and the screen say so.

Scope rule: this slice has one requirement and builds it completely (backend rules, role guard, the screen, a test per criterion). LND-RPT-004 is dropped whole, not half-built; see Deferred. A read-only report writes nothing, so it has no case-history entry to add.

## Definitions the tests rely on (assumptions A-S10c-1 to A-S10c-4 in docs/assumptions.md)
- The report covers the collection cases created in the date range (by `created_at`, UTC days as the s10a reports, A48); no range means all cases. Every figure is about those cases, whatever their source, so it keeps working when S8b adds booked loans.
- Contact rate = contacts with outcome `reached`, `promise_to_pay` or `refused_to_pay` ÷ all contacts logged on those cases.
- Promise-kept rate = promises Kept ÷ (Kept + Broken). Open promises are counted apart and are in neither side.
- Cure rate = cases with status `cured` ÷ cases.
- Recovery = the sum of the overdue amount of the cured cases (as of the last feed load that refreshed them), against the overdue amount of all the cases; recovery rate = recovered ÷ overdue. The feed carries no payments, so this is the overdue amount that cleared, not a cash receipt.
- A rate is a decimal string with 4 digits (`"0.5000"`), or `null` when its denominator is 0. Money is a decimal string with 2 digits. Counts are integers.
- Rows by bucket (the case's current bucket label); totals over all rows. Route `GET /reports/collections-performance?from=&to=`, supervisor only.
- A report over fewer than 10 cases carries `lowVolume: true` and the screen says the rates are indicative only.

## Collections performance (LND-RPT-005)
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-RPT5-01 | The report gives the contact rate: contacts logged, contacts that reached the borrower (reached, promise to pay, refused to pay) and their ratio. With 4 contacts of which 3 reached, the rate is `"0.7500"`. | LND-RPT-005 | S | Must |
| AC-RPT5-02 | The report gives the promise-kept rate: promises made, Kept, Broken, Open, and Kept ÷ (Kept + Broken). One Kept and one Broken gives `"0.5000"`; an Open promise is counted under Open only. | LND-RPT-005 | S | Must |
| AC-RPT5-03 | The report gives the cure rate: cases, cured cases and their ratio. One cured case of four gives `"0.2500"`. | LND-RPT-005 | S | Must |
| AC-RPT5-04 | The report gives recovery as exact decimal strings: the overdue amount of all cases, the overdue amount of cured cases (recovered) and their ratio; money is summed exactly (no float), e.g. 3250.00 + 8400.50 = `"11650.50"`. | LND-RPT-005 | S | Must |
| AC-RPT5-05 | The figures are given per bucket and in totals; each total equals the sum of the bucket rows, and a bucket with no case is not listed. | LND-RPT-005 | S | Must |
| AC-RPT5-06 | The date range is optional and works as in the s10a reports; a `to` before `from`, or a date that is not a real ISO date, is rejected with 400 and a readable problem, and nothing changes. The range selects cases by the day they were created. | LND-RPT-005 | S, I | Must |
| AC-RPT5-07 | With no case in the range the report answers 200 with zero counts, `"0.00"` money and every rate `null`, never a zero rate and never an error. A rate whose denominator is 0 (no promise resolved, no contact) is `null` while the others are shown. | LND-RPT-005 | S | Must |
| AC-RPT5-08 | When there are few cases the report says so: `lowVolume` is true under 10 cases and false from 10; the figures are never rounded up or padded. The seeded demo (4 loans) shows `lowVolume: true`. | LND-RPT-005 | S, boundary at 9 and 10 | Should |
| AC-RPT5-09 | The report body says `simulated: true`, and the report returns aggregates only: no account number, borrower name, note, collector name or case id appears anywhere in it. | LND-IH-007, LND-CMP-011 | S | Must |

## Access
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-RPT5-10 | Only the loan ops supervisor can read the report; the loan officer, approver, loan ops, compliance, collections and demo operator get 403, and no token gets 401. No role gains or loses an action (`view_reports` already belongs to the supervisor only). | LND-CMP-011 | U | Must |
| AC-RPT5-11 | The route accepts GET only; POST, PUT, PATCH and DELETE are rejected and no case, contact or promise changes. | LND-RPT-005 | U | Should |

## Screen
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-RPT5-12 | The Reports screen shows a fourth section, Collections performance, under the same date range: the four rates with the counts behind them, the recovery amounts, a table by bucket, the "Simulated" label, the low-volume note, and its own loading, empty and error states, so one failing report never hides the others. It works at phone and desktop widths with no horizontal scrolling. | LND-RPT-005 | Screen model and component tests; layout check at 375, 768, 1280, 1920 and 2560 px against the real API (docs/ui-checks/layout-check.md), run by hand | Should |

## Non-regression
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-RPT5-13 | The existing three reports, the S8a collections routes, and the F1, F2 and F6 (S3), S3b, s10a and s8a acceptance suites pass unedited, except that the screen test and the route lists that enumerate the report sections or routes gain the new entry. | F1, F2, F6 | S | Must |

## Deferred (whole requirements, not built, not partly built)
- LND-RPT-004 portfolio quality (vintage curves, delinquency roll rates, non-performing loan ratio): the three parts need data the system does not hold. Vintage curves need the origination month of each loan and its delinquency by months on book; roll rates need the bucket of each loan at each feed load (the case history stores the bucket only when a case opens or reopens); the NPL ratio needs the whole portfolio balance as denominator, while the simulated feed lists delinquent loans only and booked loans do not reach collections until S8b. Building any of them now would mean inventing the figures. Named in docs/deferrals.md; it needs S8b and a bucket snapshot per feed load.
- Scheduled exports (LND-RPT-006), regulatory extracts (LND-RPT-007), CSV or PDF export, charts beyond tables, caching, per-collector or per-channel splits (S8a has no collector assignment; LND-CLX-006 agency performance is deferred), cash recovery after write-off (LND-CLX-008).
- Read access for the Collections role to this report (the PRD names no report role; the supervisor reads reports, A47).
