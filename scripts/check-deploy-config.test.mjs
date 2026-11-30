import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { checkDeployConfig, settingNames } from './check-deploy-config.mjs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const ENV = '﻿# comment\nDATABASE_URL=postgres://x\nJWT_SECRET=abc\nDEMO_MODE=false\n';
const block = (name, appEnv = name) => `      - name: ${name}
        services:
          - type: web
            envVars:
              - key: APP_ENV
                value: ${appEnv}
              - key: DATABASE_URL
                fromDatabase:
                  name: db
              - key: JWT_SECRET
                generateValue: true
              - key: DEMO_MODE
                value: "false"
`;
const wrap = (...blocks) => `projects:\n  - name: whitebank\n    environments:\n${blocks.join('')}`;
const RENDER = wrap(block('develop'));
const check = (over = {}) => checkDeployConfig({ envExample: ENV, renderYaml: RENDER, runbook: '', ...over });

test('a commented-out APP_ENV does not count as set', () => {
  const commented = wrap(block('develop').replace('- key: APP_ENV\n                value: develop', '# - key: APP_ENV\n                # value: develop'));
  assert.match(check({ renderYaml: commented }).join('\n'), /environment develop does not set APP_ENV/);
});

test('a comment between key and value, and comment lines above the key, are fine', () => {
  const withComments = wrap(block('develop').replace('- key: APP_ENV\n                value: develop', '# names the environment\n              - key: APP_ENV\n                # dev or staging\n                value: develop'));
  assert.deepEqual(check({ renderYaml: withComments }), []);
});

test('every service in an environment must set APP_ENV, not only the first', () => {
  const second = '          - type: worker\n            envVars:\n              - key: DEMO_MODE\n                value: "false"\n';
  assert.match(check({ renderYaml: wrap(block('develop') + second) }).join('\n'), /environment develop does not set APP_ENV/);
  const both = second.replace('- key: DEMO_MODE\n                value: "false"', '- key: APP_ENV\n                value: develop');
  assert.deepEqual(check({ renderYaml: wrap(block('develop') + both) }), []);
});

test('a setting that only appears in a render.yaml comment is not declared', () => {
  const out = check({ envExample: `${ENV}NEW_SETTING=1\n`, renderYaml: `${RENDER}# - key: NEW_SETTING\n` });
  assert.match(out.join('\n'), /NEW_SETTING/);
});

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

test('every environment block sets APP_ENV to its own name', () => {
  assert.deepEqual(check({ renderYaml: wrap(block('develop'), block('staging')) }), []);
  const missing = check({ renderYaml: wrap(block('develop'), block('staging').replace(/ +- key: APP_ENV\n +value: staging\n/, '')) });
  assert.equal(missing.length, 1);
  assert.match(missing[0], /staging.*APP_ENV/);
  const wrong = check({ renderYaml: wrap(block('develop'), block('staging', 'develop')) });
  assert.equal(wrong.length, 1);
  assert.match(wrong[0], /staging/);
  assert.match(wrong[0], /develop/);
  assert.match(check({ renderYaml: 'envVars: []\n' }).join(), /environments/);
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

test('vercel.json builds only develop and staging and runs the monorepo commands from the root', () => {
  const v = JSON.parse(read('apps/backoffice/vercel.json'));
  assert.match(v.ignoreCommand, /VERCEL_GIT_COMMIT_REF.*develop/);
  assert.match(v.ignoreCommand, /VERCEL_GIT_COMMIT_REF.*staging/);
  assert.match(v.ignoreCommand, /\] && \[.*\] \|\| git diff --quiet/);
  // Exit 0 means skip the build: the branch condition alone must skip anything but develop and staging.
  const cond = v.ignoreCommand.split(' || git diff')[0];
  const skips = (ref) => spawnSync('sh', ['-c', cond], { env: { ...process.env, VERCEL_GIT_COMMIT_REF: ref } }).status === 0;
  assert.deepEqual(['develop', 'staging', 'feature-x'].map(skips), [false, false, true]);
  assert.match(v.installCommand, /pnpm install --frozen-lockfile/);
  assert.match(v.buildCommand, /--filter=@whitebank\/backoffice\.\.\./);
});

test('the runbook lists the environments and explains how to add one', () => {
  const runbook = read('docs/deployment.md');
  assert.match(runbook, /## Environments/);
  assert.match(runbook, /## Add an environment/);
  const recipe = runbook.slice(runbook.indexOf('## Add an environment'));
  for (const s of ['render.yaml', 'APP_ENV', 'Vercel', 'branch', 'API_BASE_URL']) assert.ok(recipe.includes(s), `the recipe names ${s}`);
  assert.match(runbook, /\| develop \|/);
  assert.match(runbook, /\| staging \|/);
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
