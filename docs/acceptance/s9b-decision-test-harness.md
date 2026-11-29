# Decision test harness against historical applications (S9b)

Priority: Must = the core of the slice; Should = cut first if time runs short.

Slice: S9b, the second cut of S9 (ROADMAP). Source: PRD P1, LND-DEC-004 (built completely: "run a draft rule set against sample or historical applications and compare outcomes with the live version before publishing"; the "or" is satisfied by the historical applications, see A-S9b-1; the comparison is with the live version and with each stored decision, see A-S9b-3), builds on LND-DEC-003 (S9a versions and maker-checker), LND-NFR-011. Requirement text: PRD section "Decisioning" table, LND-DEC-004.
How this connects to F1, F2 and F6: nothing changes for them. The harness only reads; the seeded rule set v2 stays in force, and Maria (F1), Joel (F2) and Ramon (F6) decide as before. The decision record, its replay (AC-F1-16) and the S9a publish steps are not changed and their tests stay green and unedited.
Keys as in f1-auto-approve.md. Tests are named with the AC id. S/I/U = success / invalid input / unauthorized test required. All services SIMULATED: the past applications and their inputs are simulated data, and the screen and the response say so.
Roles: the two rule-set roles of S9a (credit risk manager, tenant administrator); action `manage_rulesets`. No new role, no new top-level app, no borrower login.
Not repeated here, already covered and must stay green: replay of a decision against its stored version (AC-F1-16), the decision record is immutable (AC-F1-15), maker is not checker (AC-S9A-06), publish and rollback (AC-S9A-05, 13).

## Running the harness
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S9B-01 | A credit risk manager or tenant administrator runs a rule-set version (Draft, In review, Published or Archived) over the stored inputs of every decided application of the product. Each row names the application, applicant and stored rule-set version, shows the stored outcome, score, band and reason codes, shows the same four from the live version (the Published version in force, run over the same stored inputs) and from the tested version, and says whether the tested version differs from the stored decision and from the live version. | LND-DEC-004 | S | Must |
| AC-S9B-02 | A row differs from the stored decision, and separately from the live version, when the outcome, the score, the band or the set of reason codes differs. Each differing row lists what changed against each: outcome from and to, score from and to, reason codes added and removed. The summary counts applications tested and not run, and for each of the two comparisons the unchanged and changed rows and each outcome change (for example auto-approve to refer). A difference that comes only from an older pinned version shows against the stored decision and not against the live version. | LND-DEC-004 | S | Must |
| AC-S9B-03 | The run uses the stored inputs of each decision record and the pure `decide` function with the tested version's config. It calls no bureau, KYC/AML or core port, and writes no decision record, application, check result or case-history row. The decision records of every application are byte-for-byte the same before and after. | LND-DEC-004, LND-NFR-011 | S | Must |
| AC-S9B-04 | A decision record whose inputs cannot be run (a part missing, or `decide` refusing them) is listed as "not run" with the reason; the run still returns the other rows and the counts, and the response is 200. | LND-DEC-004 | I | Must |
| AC-S9B-05 | A version that does not exist returns 404 and nothing is recorded. | LND-DEC-004 | I | Must |
| AC-S9B-06 | Testing the version a record was pinned to gives no difference against that record (the same match as the replay of AC-F1-16), testing the version in force gives no difference against the live version for any record, and testing a draft that changes only the bands moves exactly the applications whose score falls between the live and the new threshold. | LND-DEC-004 | S | Must |
| AC-S9B-07 | Every run is recorded in the append-only rule-set change log (action test run, actor, time, version, note with the tested, changed and not-run counts) and shows in the existing change-log read. The result rows themselves are not stored; running again gives the current answer. | LND-NFR-011, P3 | S | Must |

## Access and screen
| ID | Criterion | PRD | Tests | Priority |
|---|---|---|---|---|
| AC-S9B-08 | The run route rejects a missing token with 401 and any role other than credit risk manager and tenant administrator (loan officer, approver, loan ops, supervisor, compliance, demo operator) with 403. Either of the two roles may run it, the maker on their own draft and the checker on a version in review. | LND-NFR-009, ADR-003 | S, U | Must |
| AC-S9B-09 | The rule-set review screen shows, for the selected version, a "Test against past applications" panel labelled simulated, with a Run test action. The result shows the summary counts, then a table of the differing applications with their outcome and reason-code changes, and an empty state when nothing differs. A checker sees it on an In review version before the approve and reject actions. The screen only renders: the run goes through `lib/queries.ts` and `lib/resources.ts`, the layout is decided in a pure function in `lib/`, the API refusal message is shown, and it works at phone and desktop widths. | LND-DEC-004, PRD 7.9 | UI test | Must |
| AC-S9B-10 | Seeded demo: with the seeded F1, F2 and F6 applications, a draft that raises the approve minimum above Maria's stored score shows Maria's application moving from auto-approve to refer, and the other seeded decisions unchanged unless their scores fall in the moved range. | LND-DEC-004 | S | Should |

## Left out (docs/deferrals.md)
- Shadow mode and champion/challenger (LND-DEC-009), a different requirement. Nothing of LND-DEC-004 is left out: it says "sample or historical", and the historical applications are built (A-S9b-1).
- Not a requirement, so not a deferral: approval is not blocked until a test has been run (A-S9b-2; S9a approval is unchanged).
