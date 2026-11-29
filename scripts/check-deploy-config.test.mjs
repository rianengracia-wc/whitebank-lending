import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkDeployConfig, settingNames } from './check-deploy-config.mjs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const ENV = '﻿# comment\nDATABASE_URL=postgres://x\nJWT_SECRET=abc\nDEMO_MODE=false\n';
const RENDER = `envVars:
  - key: DATABASE_URL
    fromDatabase:
      name: db
  - key: JWT_SECRET
    generateValue: true
  - key: DEMO_MODE
    value: "false"
`;
const check = (over = {}) => checkDeployConfig({ envExample: ENV, renderYaml: RENDER, runbook: '', ...over });

test('settingNames reads names after a BOM and ignores comments', () => {
  assert.deepEqual(settingNames(ENV), ['DATABASE_URL', 'JWT_SECRET', 'DEMO_MODE']);
});

test('every setting declared passes', () => {
  assert.deepEqual(check(), []);
});

test('a setting only in .env.example fails and is named', () => {
  const out = check({ envExample: `${ENV}NEW_SETTING=1\n` });
  assert.equal(out.length, 1);
  assert.match(out[0], /NEW_SETTING/);
});

test('a setting explained in the runbook table passes', () => {
  assert.deepEqual(check({ envExample: `${ENV}PORT_TIMEOUT_MS=2000\n`, runbook: '| `PORT_TIMEOUT_MS` | no |' }), []);
});

test('JWT_SECRET with sync: false or a value fails', () => {
  assert.match(check({ renderYaml: RENDER.replace('generateValue: true', 'sync: false') })[0], /JWT_SECRET/);
  assert.match(check({ renderYaml: RENDER.replace('generateValue: true', 'generateValue: true\n    value: hunter2') })[0], /JWT_SECRET/);
});

test('a credentialed connection string fails in render.yaml and in the runbook', () => {
  assert.match(check({ renderYaml: `${RENDER}# postgres://wb:pw@host/db` })[0], /render\.yaml/);
  assert.match(check({ runbook: 'postgres://wb:pw@host/db' })[0], /runbook/);
  assert.deepEqual(check({ runbook: 'postgres://<user>:<password>@<host>/db' }), []);
});

test('the real .env.example, render.yaml and runbook pass together', () => {
  assert.deepEqual(checkDeployConfig({ envExample: read('.env.example'), renderYaml: read('render.yaml'), runbook: read('docs/deployment.md') }), []);
});

test('render.yaml keeps the health check, an internal-only database and the start script; the script runs migrate, seed, serve in order', () => {
  const render = read('render.yaml');
  const regions = [...render.matchAll(/region:\s*(\S+)/g)].map((m) => m[1]);
  assert.equal(regions.length, 2, 'the service and the database each set a region');
  assert.equal(new Set(regions).size, 1, 'the database and the API are in the same region');
  assert.match(render, /healthCheckPath:\s*\/health/);
  assert.match(render, /ipAllowList:\s*\[\]/);
  assert.match(render, /startCommand:\s*sh scripts\/render-start\.sh/);
  assert.match(render, /key:\s*ALLOW_DEMO_SEED\s+value:\s*"true"/);
  const start = read('scripts/render-start.sh');
  const at = (s) => start.indexOf(s);
  assert.ok(at('migrate.js run') > -1 && at('migrate.js run') < at('seed.js') && at('seed.js') < at('main.js'));
  assert.match(start, /exit 1/);
  assert.match(start, /exec node apps\/api\/dist\/main\.js/);
});

test('vercel.json builds only develop and runs the monorepo commands from the root', () => {
  const v = JSON.parse(read('apps/backoffice/vercel.json'));
  assert.match(v.ignoreCommand, /VERCEL_GIT_COMMIT_REF.*develop/);
  assert.match(v.installCommand, /pnpm install --frozen-lockfile/);
  assert.match(v.buildCommand, /--filter=@whitebank\/backoffice\.\.\./);
});

test('the README states the migration and seeder rules, and the runbook states the free-tier limits and the redeploy steps', () => {
  assert.match(read('apps/api/README.md'), /### Rules for migrations and seeders/);
  const runbook = read('docs/deployment.md');
  assert.match(runbook, /## Free-tier limits/);
  assert.match(runbook, /Cold start/);
  assert.match(runbook, /expires 30 days after creation/);
  assert.match(runbook, /To recover:/);
  assert.match(runbook, /## Redeploy after a merge/);
  assert.match(runbook, /S3b, S10a and S9a/);
  // A new migration or seeder needs no manual step: the start script is the only place that runs them.
  assert.match(runbook, /A new migration or seeder needs nothing/);
  assert.doesNotMatch(read('scripts/render-start.sh'), /read |prompt/);
});
