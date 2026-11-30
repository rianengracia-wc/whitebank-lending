---
name: web-conventions
description: Conventions for the staff UI in this repo. Use when writing or changing code in apps/backoffice or packages/ui.
---
# Web conventions

- **Stack:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui on Radix, react-hook-form with Zod. Shared components live in `packages/ui`; screens in `apps/backoffice`. `apps/web` and `apps/admin` stay empty.
- **Layers in `apps/backoffice` (follow them for every new screen):** components render only; hooks hold state and data; pure functions decide and word things; one typed module owns the API calls.
  - `lib/resources.ts`: one typed function per API call. Components and hooks never write an endpoint path or call `fetch`. A new route also needs an entry in the proxy allow-list (`app/api/bff/[...path]/route.ts`), or the screen gets a 404.
  - `lib/queries.ts`: TanStack Query hooks over the resources (`useApplications`, `useCase`, mutations that invalidate the `applications` key). Use them for every read and write; no `useEffect` fetching, no hand-rolled loading state. The provider is in `app/layout.tsx` (`lib/providers.tsx`) and the cache is cleared on sign-out.
  - `lib/*.ts` (pure, no React): what a screen decides or says: which action fits a status and role (`case-model.ts`), wording, status tone (`status.ts`), form schema and mapping (`application-form.ts`). Unit-test these (Vitest, no rendering). If a component has an `if` that decides what to say or do, it belongs here.
  - Components: JSX, classes and the trivial show or hide. They take data from a hook and text from a pure function.
  - Test a component only for what it renders from given data and for its role-based display; test the logic where it lives. Component tests use `renderAs` (it provides a fresh query cache); mock the network with `mockApi`.
  - `pnpm dev` watch-builds the shared packages. The apps import `packages/*` from `dist`.- **Build against the contract:** use the API's OpenAPI document and DTO types. Do not start a screen before its API contract is frozen.
- **Money is display only.** The API sends decimal strings. Show them with the shared formatter in `packages/ui`. Never `parseFloat`, `Number()` or do arithmetic on money in the UI; a schedule or total comes from the API.
- **Roles:** hiding actions by role is cosmetic. The API enforces permissions (ADR-003). Navigation and actions follow the role, and a 403 from the API is shown as a readable message.
- **Outcomes:** plain status (Approved, Referred, Declined, Pending booking, Booked), the reason codes, and a confirmation step before consequential actions (submit, approve, book). Show RFC 9457 `detail` text for errors. Simulated results carry their label.
- **Responsive:** every screen usable at phone and desktop widths with no horizontal scroll or hidden actions. A screen is judged at 375, 768, 1280, 1920 and 2560 px, not only the two the criteria name.
- **Layout (basic rules, never skip):**
  - The shell (`packages/ui` `AppShell`) gives every screen one content column: fluid up to 1600 px, then centred. A screen never sets its own narrow `max-w` cap and never left-aligns itself inside a wide area.
  - Lists, queues and cases fill that column. A case uses two columns from `xl`. A form page is a white card in a centred column (up to 1024 px), fields in two columns from `sm`, consents and actions full width, and a side panel from `xl`.
  - The page header and the content below it share one width and right edge.
  - No browser-default controls: use `Select`, `inputClass` and `Button`. A select has a drawn chevron; a fieldset has no border (use a `hr`).
  - Interaction basics, on every control: a pointer cursor on anything clickable (the base rule in `globals.css` does it; Tailwind 4 removed it), `not-allowed` when disabled, a hover state, the one amber focus ring, a 44 px target, and a visible disabled state. Never ship a control without them.
  - Run `docs/ui-checks/layout-check.md` for every screen you add or change; it must report no failures.
- **Proxy routes:** a route a screen calls needs its entry in the BFF allow-list (`app/api/bff/[...path]/route.ts`) and a case in `server.test.ts`, in the same task as the screen. Mocked UI tests cannot see a missing entry; the real-API walkthrough can.
- **A new request on an existing page** must degrade without an alert when it fails or is not mocked, or its route goes into the shared `mockApi` default in the same task. A new fetch that adds an alert to a page breaks the existing tests that count alerts.
- **Design:** use the `impeccable` skill to shape, critique and polish screens. Restrained, banking-appropriate; no decoration for its own sake.
- **Tests:** Vitest. Mostly unit tests (Zod schemas, status mapping, money formatter), a few component tests (role-based rendering, outcome and reason-code display). Name tests with their AC id. Playwright specs for F1 and F2 only if time allows.
