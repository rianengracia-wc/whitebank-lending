# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Bank staff who work loan cases in a staff console (`apps/backoffice`), each in a different role:
- Loan officer (Paolo Tan): enters an application, sees the decision, accepts the offer on the borrower's behalf.
- Approver (Rina Aquino): reviews referred cases within a PHP 1,000,000 authority limit.
- Loan operations (Marco Bautista): prepares the booking (the maker).
- Loan operations supervisor (Ella Reyes): approves the booking (the checker), never the person who prepared it.

Second audience: challenge evaluators who sign in as each role and judge, within minutes, whether each role's journey is clear and correct. Staff come first.

## Product Purpose
WhiteBank Lending takes a personal loan from application to booked loan: intake with consents, an explainable and reproducible credit decision, referral and approval within authority limits, a maker-checker booking, and a simulated core that creates the loan account, an exact repayment schedule and the disbursement. It is the MVP slice for the AI'm Ready Product Engineer Challenge. Success is a complete, correct, understandable journey per role, with rules enforced on the backend.

## Positioning
Every decision can be explained and reproduced (inputs, rule set version, reason codes), the same person can never both prepare and approve a booking, money is exact, and anything produced by a simulated external service says so.

## Operating Context
- Staff work in a browser at desktop width, with phone width also required (375 px and 1280 px are both checked).
- Flow F1 (auto-approved, Maria Santos) is built; F2 (referral and counter-offer, Joel), hardening and the failure paths are next.
- Defaults are currency PHP, locale en-PH and Asia/Manila time. Tenant branding and localisation (language, currency, date formats) are in scope (`LND-PLT-003`); bank-specific settings and branding live in configuration, never in code (`LND-NFR-007`).
- External services (bureau, KYC and AML, core banking, e-signature, disbursement) are simulations inside the repo.

## Capabilities and Constraints
- Roles and permissions are enforced by the API; the UI follows them only cosmetically.
- Money is a decimal string end to end; the UI formats it and never does arithmetic on it. Schedules and balances come from the core.
- Statuses are shown in plain words: Submitted, Auto-approved, Referred, Declined, Offer accepted, Pending booking approval, Booked.
- Consequential actions (accept offer, prepare booking, approve booking) ask for confirmation and say what will happen.
- Decline wording shown to a borrower is borrower-safe; staff see reason codes with staff text.
- Web application only; no mobile app. Customer web and admin apps are not built in the MVP.
- Undecided: the exact set of tenant-overridable theme fields and where tenant settings are edited (the admin console is deferred).

## Brand Commitments
- The product name is WhiteBank Lending. The default theme is the WhiteBank variant used by the prototype (ink and slate neutrals with a gold accent; Bricolage Grotesque, Manrope and JetBrains Mono), which builds on the White Cloak design system. No WhiteBank theme file is available to verify it against.
- A tenant can override the theme (colours, logo, product name) through configuration.
- The screens are our own design. The prototype is a reference for behaviour only and is not copied.

## Evidence on Hand
- `WhiteBank Lending PRD.md`, the challenge Mechanics document and the Workflow Port Kit, kept outside the repo in `../whitebank-lending-references/`.
- The prototype (`out-of-reference/`), used for behaviour only.
- Synthetic seed data only: four staff users, the applicant Maria Santos; the personas Joel (F2) and Ramon (F6) arrive with their slices.
- The shared "White Cloak Design System" artifact (the parent company brand, checked 2026-11-29): it has a single default theme and no WhiteBank theme. It shares our gold (`#d88728`, `#a5631a`), the three fonts and the amber focus ring; its ink (`#23292e`), status colours (seafoam, crimson) and radii (8, 12, 18 px) differ from the prototype's WhiteBank tokens that we use.
- Not available: a WhiteBank brand guide or theme file, a WhiteBank logo asset, real customers or real bureau data. None of these may be invented.

## Product Principles
1. Make every outcome legible: what was decided, why, by whom and when, in words a person can act on.
2. Confirm before a consequence, and show what is about to happen (who, how much, how long).
3. A simulated result is never presented as real.
4. The screen shows only what the signed-in role can act on, but never relies on hiding for security.
5. Plain language over codes and jargon; errors name the problem and the way out.

## Accessibility & Inclusion
WCAG 2.2 AA: sufficient contrast, full keyboard operation, visible focus, labelled controls, targets of at least 44 px, and no loss of function at 375 px or 1280 px.
