# Backoffice

Staff console (Next.js 16, React 19, Tailwind 4). Screens: sign-in, applications list, new application, case view, booking queue. The shell and shared components live in `packages/ui` (`@whitebank/ui`); types and the role rules come from `@whitebank/core/shared`.

## Run against the API

Start PostgreSQL and the API first (see `apps/api/README.md`: migrate, seed, `JWT_SECRET`), then from the repository root:

```bash
pnpm install
pnpm dev   # watch-builds the shared packages next to next dev: the app imports packages/* from their built dist
# or, once: pnpm build, then API_BASE_URL=http://localhost:3001 pnpm --filter @whitebank/backoffice dev   # http://localhost:3000
```

`API_BASE_URL` defaults to `http://localhost:3001`. Open http://localhost:3000, sign in with a demo user (the sign-in screen lists them; password `Demo#2026`):

| User | Role | Lands on |
|---|---|---|
| paolo | Loan officer | Applications (can create applications, accept offers) |
| rina | Approver | Applications (read only) |
| marco | Loan operations | Booking queue (prepares bookings) |
| ella | Loan operations supervisor | Booking queue (approves bookings; does not prepare, A-S15A-1) |

Maria's journey: paolo creates the application and accepts the offer, marco prepares the booking, ella approves it (a different user than the preparer), then the case shows the loan account number, schedule and disbursement.

## How the code is layered

Components render. lib/queries.ts (TanStack Query) holds data and mutation state, lib/resources.ts has one typed function per API call, and pure functions in `lib/<feature>/` (`lib/shared/case-model.ts`, `lib/shared/status.ts`, `lib/applications/application-form.ts`) decide what a screen says or does, so they are unit-tested without rendering. Components live in `components/<route>/`, `components/case/` (the case page and its panels) or `components/shared/`; see "Frontend conventions" in the root `AGENTS.md` for the placement rule.

## How it talks to the API

The browser never sees the token. `POST /api/session` signs in through the API and stores the token in an `httpOnly`, `sameSite=lax` cookie (secure in production); `DELETE /api/session` signs out. `/api/bff/[...path]` forwards to the API with `Authorization: Bearer` from the cookie (and the `Idempotency-Key` header), but only for the routes the screens use (an allow-list; anything else is a problem+json 404 or 405, `auth/*` is never forwarded, and a POST from another origin is refused). A screen that needs a new API route needs the allow-list entry too. `proxy.ts` (the Next 16 name for middleware) sends unsigned users to `/login`. Navigation and buttons follow the role but only cosmetically: the API enforces permissions. API errors are shown as their `detail` text.

## Build, test, lint

```bash
pnpm --filter @whitebank/backoffice build
pnpm --filter @whitebank/backoffice start   # http://localhost:3000
pnpm --filter @whitebank/ui --filter @whitebank/backoffice test   # Vitest + React Testing Library
pnpm --filter @whitebank/ui --filter @whitebank/backoffice lint
```

jsdom cannot measure real widths, so the 375 px and 1280 px behaviour is checked in a browser.
