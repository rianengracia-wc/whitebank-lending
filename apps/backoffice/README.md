# Backoffice

Staff console shell (Next.js 16, Tailwind 4). S0 renders the application shell only: product name, a placeholder navigation entry and an empty content area. The shell lives in `packages/ui` (`@whitebank/ui`).

## Run

From the repository root, after `pnpm install`:

```bash
pnpm --filter @whitebank/ui build        # the app consumes the built package
pnpm --filter @whitebank/backoffice dev  # http://localhost:3000
```

## Build and start

```bash
pnpm --filter @whitebank/backoffice build
pnpm --filter @whitebank/backoffice start   # http://localhost:3000
```

`pnpm build` at the root builds the UI package first (turbo `^build`).

## Test and lint

```bash
pnpm --filter @whitebank/ui --filter @whitebank/backoffice test   # Vitest + React Testing Library
pnpm --filter @whitebank/ui --filter @whitebank/backoffice lint
```

jsdom cannot measure real widths, so the 375 px and 1280 px behaviour is checked in a browser.
