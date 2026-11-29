## MODIFIED Requirements

### Requirement: The credit risk manager and tenant administrator roles exist and are narrow
The system SHALL have two more seeded roles, credit risk manager (Celia Ortiz) and tenant administrator (Leo Santiago), A-S9a-1. They SHALL be the only roles with the `manage_rulesets` action and the only users of the rule-set routes. They SHALL have no case, queue, booking or approval access: every route not listed for them, except sign-in and `GET /auth/me`, SHALL answer 403, changing nothing. The route list test SHALL list the ten rule-set routes with their roles (LND-PLT-001, LND-WF-005, ADR-003 R1).

#### Scenario: AC-S9A-16 the new roles cannot act on a case
- **WHEN** the credit risk manager or the tenant administrator lists applications, opens a case, recommends, approves, or prepares a booking
- **THEN** each answers 403 and nothing changes

#### Scenario: AC-S9A-16 the new roles sign in and land on a role home
- **WHEN** Celia and Leo sign in
- **THEN** each receives a token and a role of credit_risk_manager or tenant_admin, and `GET /auth/me` returns that role

#### Scenario: AC-S9A-16 the route list test knows every rule-set route
- **WHEN** the route list test runs
- **THEN** it lists the ten rule-set routes with their roles, and no route is open except health and sign-in
