import test from 'node:test';
import assert from 'node:assert/strict';
import { scopeFilter } from './ci-scope.mjs';

const base = 'origin/develop';
const filtered = `--filter=...[${base}]`;

test('D5: UI-only change is filtered', () => {
  assert.equal(scopeFilter(['apps/backoffice/src/page.tsx'], base), filtered);
});

test('D6: shared package change uses the dependents form (turbo expands to both apps)', () => {
  assert.equal(scopeFilter(['packages/core/src/index.ts'], base), filtered);
});

test('root file change runs everything (no filter)', () => {
  for (const f of ['package.json', 'pnpm-lock.yaml', 'turbo.json', '.github/workflows/ci.yml']) {
    assert.equal(scopeFilter(['apps/api/src/main.ts', f], base), '');
  }
});
