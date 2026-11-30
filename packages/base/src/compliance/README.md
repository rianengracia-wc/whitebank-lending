# Compliance module

A sanctions decline (KO_SANCTIONS) is escalated to Compliance. The status stays `Declined`; the escalation is a row in
`compliance_escalations` (one per application, append-only like `case_history`), not a status (design D9, A44).

## What it does

- `escalate(m, app, record)`: called by `DecisionService.record` in the decision transaction, for a KO_SANCTIONS decline
  only. Inserts the escalation row (reason code, the rule and the stored KYC/AML check result) and appends the history
  entry "Escalated to Compliance" (actor system, Declined to Declined, simulated). A second call for the same
  application fails on the unique key and rolls the caller back.
- `assertWritable(m, applicationId)`: throws 409 "This case is under Compliance review and is read-only." when an
  escalation row exists. Called first by the recommendation, approval, offer acceptance and booking actions.
- `GET /queues/compliance` (optional `limit`, `offset`; `X-Total-Count` always, S14a) and `GET /applications/:id/compliance`: role `compliance` only. The detail returns the
  knockout, the staff text, the stored KYC/AML check result with its raw simulated reply, the escalation time and
  `simulated: true`. 403 for a case that was not escalated, 404 for an unknown id.

## Read-only rule

An escalated case accepts no change from any role. `ApplicationDto.readOnly` is true when the escalation row exists.
The `Declined` status already refuses every action with 409; the explicit check gives the clear message and survives a
future status change.

## Redaction rule (applied by the applications service, design D10, task 4.3)

`redactForRole(role, caseView)` in `packages/core/src/shared` is applied to the decision (read and replay), the history
entries and the application DTO of an escalated case when the caller is not Compliance. They see: outcome decline, the
generic borrower text as the only reason (code `DECLINED`), no rule results, no factor points, no `kycCleared`; history
keeps time, actor, action text and status change and drops `note`, and the escalation entry reads "Reviewed". The stored
record and history are unchanged (ADR-005); no response for those roles contains `KO_SANCTIONS` or "sanction".
