## Context

`ruleset_versions` holds a jsonb `config` per (tenant, product, version) and nothing else: no state, no author. Intake pins `ORDER BY createdAt DESC, version DESC` (`packages/base/src/applications/applications.service.ts`), so any inserted row goes live at once. v2 is seeded one second after v1 purely so tests see pinning. Approvals, referral, booking and replay read the version by the application's pinned id or the decision record's version string, never "the newest", so they already keep the old values (LND-PC-006). `decide` takes a `RuleSetConfig` and is not touched.

Roles are a closed list in `packages/core/src/shared/roles.ts`; ADR-003 requires server-side enforcement in the service, inside the transaction. The PRD (6.3, LND-WF-005) names the maker-checker pair: a second credit risk manager or the tenant administrator, whichever did not draft the change.

## Goals / Non-Goals

**Goals:**
- Draft, review, publish and rollback of the rule set under a server-enforced maker-checker.
- New applications use the Published version; in-flight ones and replays keep theirs.
- F1, F2 and F6 behave exactly as before.

**Non-Goals:** the cut list in `docs/acceptance/s9a-ruleset-publish.md`: effective dates, editing knockouts, scorecard, triggers or reason codes, other configuration types, export and import, test harness, shadow mode, configurable maker-checker actions, several products or tenants.

## Decisions

**D1. State lives on the version row.** `ruleset_versions` gains `status` (draft, in_review, published, archived), `drafted_by`, `approved_by`, `published_at`, `rejection_reason`, `based_on_version`. A partial unique index on (tenant_id, product_id) where status = 'published' makes "one Published per product" a database fact. A trigger also refuses any change to the config, version number or product of a version that has left Draft, and any delete (ADR-005 R2), so a decision's version always loads unchanged; a status change stays allowed. Alternative, a separate pointer table: rejected, a second source of truth for the same answer.

**D2. Intake reads the Published row.** The lookup becomes `status = 'published'` (one row). The migration marks the newest existing row Published and archives the rest; the seed inserts v1 Archived and v2 Published, so a fresh database behaves as today. The replay query stays keyed by version string and ignores status, so Archived versions replay (AC-S9A-12, 20).

**D3. Version numbers.** The next number is `v<max+1>`, computed after locking the product row (`SELECT ... FOR UPDATE`); the existing unique constraint is the backstop. The embedded `config.version` is set to the same string, because decision records copy it.

**D4. Draft content is two typed groups, not JSON.** Draft and edit bodies carry `bands` (`approveMin`, `referMin`, `maxAutoAmount`) and `authorityLimits` (approver user id to decimal string). A pure validator in `packages/core` checks them: integer scores, `approveMin >= referMin`, money as two-decimal strings through `Money`, limits only for existing approver users. The saved config is the base version's config with those two groups replaced, so nothing else can change. An empty set of limits is refused: no approver could then approve a case. Alternative, accept a whole `RuleSetConfig`: rejected, it would let a draft change knockouts and send shapes that `decide` throws on.

**D5. Transitions run under a product-row lock.** Every change locks the tenant's product row (`SELECT ... FOR UPDATE`), checks the state, then writes the change and its change-log row in the same transaction; a wrong state is 409. Publish archives the current Published row and publishes the target there, so two simultaneous publishes publish once (the second waits, then sees Published and gets 409; AC-S9A-07) and there is never a moment with two or none Published. Chosen over conditional updates because one lock also serialises version numbering and rollback. The maker-is-not-checker rule applies to approve and to reject. Approve also refuses (409) a version whose base is no longer the Published version, because publishing it would silently undo the newer publish; the maker then drafts again from the Published version. The checker is compared with `drafted_by` in the service before the update (AC-S9A-06; ADR-003 R2).

**D6. Rollback is a new draft.** `POST /rulesets/{id}/rollback` copies that version's two groups into a new Draft based on the current Published version (unchanged parts stay current), with the next number; it goes through submit and approval with a different checker (AC-S9A-13). History is never rewritten, which is why a decision's version always loads. Rolling back to the Published version is 409, to an unknown id 404.

**D7. Roles and actions.** New roles `credit_risk_manager` and `tenant_admin`, one new action `manage_rulesets` held by both and nobody else. Both are seeded (A-S9a-1) so a demo has two sign-ins and either can be maker or checker. They hold none of the case, booking or approval actions, so the existing guards already answer 403 for them. Alternative, one role plus a "second user" check: rejected, the PRD names both roles.

**D8. Routes** (all `manage_rulesets`): `GET /rulesets`, `GET /rulesets/{id}` (with the diff against Published), `POST /rulesets` (new draft from Published), `PUT /rulesets/{id}` (Draft and maker only), `POST /rulesets/{id}/submit`, `/approve`, `/reject` (reason required), `/rollback`, and `GET /rulesets/change-log`. Money crosses as decimal strings.

**D9. Change log.** `ruleset_change_log` (id, tenant, version id, action, actor, at, note) is insert-only; the service has no update or delete path, and a test asserts the module issues none (same approach as the decision record, ADR-005).

**D10. Screen.** One backoffice page `app/rulesets` with pure functions in `lib/ruleset-model.ts` (badge text, allowed actions per role and status, diff rows, form checks mirroring the server). Data goes through `lib/queries.ts` and `lib/resources.ts`; components only render. Buttons are hidden by role; the API still denies them.

## Assumptions (to record in docs/assumptions.md)
- **A-S9a-1** Both roles are seeded: Celia Ortiz (credit risk manager) and Leo Santiago (tenant administrator). Either may draft or approve, never both on one version.
- **A-S9a-2** Drafts change only bands and authority limits.
- **A-S9a-3** A version takes effect when published; effective dates are cut.
- **A-S9a-4** Rejection returns the version to Draft for the same maker; drafts cannot be deleted in this slice.

## Risks / Trade-offs
- Tests that insert a rule set by SQL change in set-up only: `applications.spec.ts` and `intake.acceptance.spec.ts` (both AC-F1-10). The `createRuleSetVersion` helper in `packages/base/src/test-support/index.ts` now publishes the version it adds and archives the old one, so the F2 tests that use it needed no edit. `schema.spec.ts` counts the two new users and the extra migration. The AC-F1-10 scenario "a version added is used for a new application" no longer holds, so it is a MODIFIED requirement (application-intake delta) and that test publishes v2 first. No F1, F2 or F6 expectation changes.
- `openapi.spec.ts` asserts the exact route list and gains the nine routes; the AC-S9A-16 test covers 401 and 403 on each; `roles.spec.ts` and every `Record<Role, ...>` gain the two roles.
- Shortcut: the diff is computed on read, not stored; fine at this size.
- The seeded v2 stays so F2 behaviour (referral triggers, Rina's limit) is unchanged; a real tenant would start at v1.
- Worth adding later: effective dates, a test harness before publish, deleting abandoned drafts, and an ADR for configuration versioning once more configuration types join (ADRs are not edited in this change).
