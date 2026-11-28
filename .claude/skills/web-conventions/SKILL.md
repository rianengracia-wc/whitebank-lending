---
name: web-conventions
description: Conventions for the staff UI in this repo. Use when writing or changing code in apps/backoffice or packages/ui.
---
# Web conventions

- **Stack:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui on Radix, react-hook-form with Zod. Shared components live in `packages/ui`; screens in `apps/backoffice`. `apps/web` and `apps/admin` stay empty.
- **Build against the contract:** use the API's OpenAPI document and DTO types. Do not start a screen before its API contract is frozen.
- **Money is display only.** The API sends decimal strings. Show them with the shared formatter in `packages/ui`. Never `parseFloat`, `Number()` or do arithmetic on money in the UI; a schedule or total comes from the API.
- **Roles:** hiding actions by role is cosmetic. The API enforces permissions (ADR-003). Navigation and actions follow the role, and a 403 from the API is shown as a readable message.
- **Outcomes:** plain status (Approved, Referred, Declined, Pending booking, Booked), the reason codes, and a confirmation step before consequential actions (submit, approve, book). Show RFC 9457 `detail` text for errors. Simulated results carry their label.
- **Responsive:** every screen usable at phone and desktop widths with no horizontal scroll or hidden actions.
- **Design:** use the `impeccable` skill to shape, critique and polish screens. Restrained, banking-appropriate; no decoration for its own sake.
- **Tests:** Vitest. Mostly unit tests (Zod schemas, status mapping, money formatter), a few component tests (role-based rendering, outcome and reason-code display). Name tests with their AC id. Playwright specs for F1 and F2 only if time allows.
