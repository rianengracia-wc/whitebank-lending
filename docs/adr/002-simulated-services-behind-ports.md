# ADR-002: Simulated external services behind ports

Status: Proposed (2026-11-28)

## Context
No external provider is available or allowed in the MVP (Mechanics: simulate everything, call no real API). A real provider must be able to replace a simulator later without changing workflow or decision logic (LND-IH-001, IH-007, Mechanics standard 9).

## Decision
- R1: Every external system (bureau, KYC/AML, core banking, disbursement) is reached only through a port interface in packages/contracts. Feature modules never call a provider or an HTTP client directly.
- R2: Each port has a simulated adapter with deterministic responses driven by seeded personas.
- R3: Each simulated adapter has failure switches: outage, timeout, malformed reply, and (core) failure after commit.
- R4: Simulated output is labelled "simulated" in the UI, the decision record and the case history.
- R5: The failure switches are changeable only through a dev-only endpoint enabled by an environment flag (A23).

## Alternatives considered
- Stub objects in tests only: rejected, the demo and video need the failure cases in the running app.
- A mock HTTP server per provider: rejected, more moving parts than one weekend allows.

## Consequences
The workflow and decision logic are testable with failures on demand, and a real adapter drops in later. Cost: an interface per service and a conformance suite per port (LND-IH-009).

## Reconsider if
A provider's real API shape forces a port change, or the dev environment provides sandbox providers.
