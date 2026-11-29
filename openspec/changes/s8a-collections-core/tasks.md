## 1. Baseline, interfaces and contracts

- [x] 1.1 Run the tests that iterate roles or seeded users (`roles.spec.ts`, `security.spec.ts`, `auth-and-roles.acceptance.spec.ts`, `compliance-roles.acceptance.spec.ts`, `nav.test.ts`) and note which assert an exact role list or count; apply the conflict rule of design D1.
- [x] 1.2 `packages/core/src/shared/roles.ts`: role `collections` (label "Collections"), action `work_collections` for it alone, left out of `CASE_ROLES`; `roles.spec.ts` asserts the new table and that every other role's actions are unchanged (AC-S8A-19).
- [x] 1.3 `packages/contracts/src/index.ts`: `DelinquencyFeedPort`, `DelinquentLoan` (with a `source` field, design D2), `DELINQUENCY_FEED_PORT`, all with `simulated: true` and money as strings.
- [x] 1.4 `packages/core`: DTOs (overview, queue row, case detail, contact, promise, load result), bucket and outcome and channel code lists, problem codes `CONTACT_OUTSIDE_HOURS`, `CONTACT_FREQUENCY_LIMIT`, `PROMISE_ALREADY_OPEN`.
- [x] 1.5 Contact input validation (channel, outcome, note length, promise amount and date shape) for AC-S8A-09 and AC-S8A-11, built in `packages/base/src/collections/contact-input.ts` (it needs the money check and code lists from core, which contracts must not import); tested by the invalid-input acceptance tests and the screen model tests.

## 2. Data and simulator

- [x] 2.1 Migration `1764006000000_collections`: `sim_delinquent_loans`, `collections_config`, `collection_cases`, `collection_contacts` (append-only trigger), `collection_case_history` (append-only trigger), `collection_promises` (partial unique index on open promise); the collections code reads and writes through raw SQL like the simulated core, so no TypeORM entity is added.
- [x] 2.2 `SimulatedDelinquencyFeed` in `packages/base/src/simulators` bound to `DELINQUENCY_FEED_PORT` in `SimulatorsModule`; add `delinquency_feed` to `SIMULATOR_NAMES` and `MODES_FOR` (off, outage, malformed), honour it in the adapter, and add its conformance case (normal, outage, malformed) to the per-port suite. First check which S3 tests list the switch names (design D2 conflict rule).
- [x] 2.3 Seed: collections configuration v1 (bounds, hours, frequency, promise limits), Jun Ramos (`collections`, new `SEED_IDS` entry) and the four `sim_delinquent_loans` rows, `ON CONFLICT DO NOTHING`; `seed.ts` and `schema.spec.ts` checks for AC-S8A-20 (twice leaves one of each; no `sim_loan_accounts` row for them).

## 3. Rules and service

- [x] 3.1 `collections/bucket.ts` and `collections/contact-rules.ts`: pure `bucketFor(config, days)` and `checkContactRules(config, now, earlier)`; unit tests for AC-S8A-02 (edges 1, 30, 31, 60, 61, 90, 91), AC-S8A-15 (07:59, 08:00, 18:59, 19:00, and the 23:30 UTC case), AC-S8A-16 and AC-S8A-17.
- [x] 3.2 `CollectionsService.loadFeed`: one transaction, upsert on (tenant, account), cure absent loans, resolve promises (Kept or Broken), answer 503 if the port throws.
- [x] 3.3 `CollectionsService.overview`, `queue(bucket)` and `case(id)`: exact sums (SQL `SUM` over `numeric(18,2)`, normalised, never a float), ordering, 404 for an unknown id, field error for an unknown bucket.
- [x] 3.4 `CollectionsService.logContact`: lock the case row, check rules with the injected `COLLECTIONS_CLOCK`, insert contact and promise in one transaction, 409 for a second Open promise; nothing logged but ids and codes.
- [x] 3.5 Read the newest collections configuration in the service; write `collection_case_history` entries from the load and from `logContact` in the same transactions (design D9b); add the daily trigger provider with `tick(now)` (design D9a).
- [x] 3.6 `CollectionsController` with `@Roles('collections')` on every route, `CollectionsModule` imported by `AppModule` (wiring only in `apps/api`).

## 4. API acceptance tests (apps/api/src/acceptance/s8a/, named with the AC id)

- [x] 4.1 AC-S8A-01, 04, 05, 06: load creates cases with Teresa in 31-60; second load keeps one case and the log; a loan gone from the feed is Cured; the simulated label is on every response. Include a concurrent double load that ends with one case per loan.
- [x] 4.2 AC-S8A-02, 03: bucket edges through the load; the overview total is the exact decimal sum on amounts that break a float sum.
- [x] 4.3 AC-S8A-07, 08: queue order and bucket filter, unknown bucket rejected; case view and 404.
- [x] 4.4 AC-S8A-09, 10: a contact is stored with collector, server time and the configuration version; invalid inputs (S, I); no edit or delete route and the database refuses UPDATE and DELETE; a log capture shows no note or borrower name.
- [x] 4.5 AC-S8A-11, 12, 13: promise stored Open and linked; every invalid promise stores nothing; second Open promise is 409; Kept and Broken at the next load (move the as-of date with the clock provider).
- [x] 4.6 AC-S8A-14, 15, 16, 17: night call refused with 422 and nothing stored; the four hour edges; one per day and three per rolling 7 days; every channel refused at 22:30.
- [x] 4.7 AC-S8A-18, 19: Jun signs in and reads `/auth/me`; every route not listed for Jun answers 403, asserted from the route list; update the existing exact route-list test (S3 "every route stays closed") for the five new routes, with the reason; each other role gets 403 on every collections route and nothing changes, no token 401; Jun gets 403 on application, decision, booking, approval and compliance routes and on listing or opening an application; existing roles' action lists are unchanged.
- [x] 4.8 AC-S8A-23, 24, 25: the daily trigger loads once per Manila day (call `tick` three times); a v2 configuration inserted in the test applies to new loads and contacts while v1 records are unchanged; the history shows opened, contact, promise recorded, promise broken in order and the database refuses update and delete of a history row.
- [x] 4.9a AC-S8A-27: outage and malformed make the load answer 503 with nothing changed (cases, history, promises) and the next load works; only the demo operator sets the switch, refused with demo mode off, unknown mode is a field error and leaves the state unchanged.
- [x] 4.9 AC-S8A-26: a contact and a promise on a Cured case answer 409 and store nothing; the case and its history still read.
- [x] 4.10 AC-S8A-21: run the F1, F2, S3 and S3b acceptance suites and confirm none was edited (`git diff` on those files is empty).

## 5. Backoffice (load the `web-conventions` skill first)

- [x] 5.1 `lib/collections-model.ts` with pure functions (bucket labels and tones, refusal wording from the problem code, contact form validation, promise display) and Vitest tests; `nav.ts` item for `work_collections` and its navigation assertion in `collections-model.test.ts` for AC-S8A-22.
- [x] 5.2 `lib/resources.ts` and `lib/queries.ts`: feed load, overview, queue, case, log contact (no `fetch` in components).
- [x] 5.3 `app/collections/page.tsx` (overview and queue, "Load the daily feed" button next to a "Simulated" label) and `app/collections/[id]/page.tsx` (figures, contact form, promise, case history), "Simulated" tag, refusal shown in words.
- [x] 5.4 AC-S8A-22: component tests in `collections-screens.test.tsx` (including the not-allowed message for another role); the phone-to-desktop widths are checked by hand with the layout check at 375, 768, 1280, 1920 and 2560 px against the real API (jsdom cannot measure layout).

## 6. Docs and verification

- [x] 6.1 `docs/assumptions.md`: A-S8a-1 to A-S8a-3 as in design.md; the Deferred list in the acceptance file in ROADMAP.md terms; `docs/ROADMAP.md`: LND-CLX-001, 004 and 007 marked In (each built completely), with CLX-002, 003, 005, 006, 008, SS-007 and CMP-009 still Deferred as whole requirements (F7 steps 3 and 4); `docs/deferrals.md`: update only the S8a row (add CLX-006 agencies, P2; note that booked loans into collections is S8b and reports are S10c); `docs/STATUS.md`: S8a lines and the priority-count table with the new acceptance file; `docs/architecture.md` if it lists modules.
- [x] 6.2 Run lint, typecheck, build and the test suites against Postgres; the F1, F2, S3 and S3b acceptance files are unedited (git diff empty). `apps/api/src/cli.spec.ts` (3 tests that spawn ts-node) timed out on this machine and is not verified here.
- [ ] 6.5 Run `/spec-review`, then `/code-review` (user-invoked), and fix what they find.
- [ ] 6.3 Before the PR: rebase on develop and keep edits in shared files (roles.ts, entities.ts, seed-data.ts, app.module.ts, STATUS.md, ROADMAP.md) to this slice's own lines; use only migration numbers 1764006000000 to 1764006999999. Do not push.
- [ ] 6.4 Output for the PR: specs relied on, this change folder, tasks done, and the four spec gaps in design.md.
