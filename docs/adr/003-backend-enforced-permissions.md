# ADR-003: Permissions and business limits are enforced on the backend

Status: Accepted (2026-11-28)

## Context
Compliance is strict about who can do what. Mechanics: role permissions, maker-checker and authority limits must hold even if someone bypasses the UI; hiding buttons is not enough.

## Decision
- R1: Every API route requires a valid JWT (401 otherwise) and passes a role guard (403 otherwise), except `GET /health`, which is open so probes and CI can call it and returns only status fields (no configuration, credentials or personal data). Any other route with no guard is a defect. (Health exemption amended 2026-11-28.)
- R2: Authority limit, state check, maker is not checker, and the override reason are enforced in the service layer, inside the database transaction, never only in a DTO or the UI.
- R3: The authority limit is read from the seeded configuration pinned to the application's rule-set version.
- R4: UI hiding of actions by role is cosmetic only; every hidden action is also denied by the API and has an unauthorized test.

## Alternatives considered
- Guards only, with rules in controllers: rejected, rules would be skipped by any other caller of the service.
- A policy engine (ABAC library): rejected, too heavy for the MVP scope; amount-based limits cover the requirement.

## Consequences
Rules hold for any caller and are testable at the API. Cost: each rule needs an API-level test from the wrong role.

## Reconsider if
Branch or product-level access (ABAC, LND-NFR-009) or configurable approval matrices (LND-WF-004 full) come into scope.
