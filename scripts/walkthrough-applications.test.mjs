import test from 'node:test';
import assert from 'node:assert/strict';
import { isLocal, parseArgs, runWalkthrough } from './walkthrough-applications.mjs';

const ENV = { WALKTHROUGH_USER: 'officer', WALKTHROUGH_PASSWORD: 'pw' };

/** A fake API: records every call, answers like the real routes for the calls the script makes. */
function fakeApi({ failCreateAt = null } = {}) {
  const calls = [];
  let created = 0;
  const fetch = async (url, init = {}) => {
    const path = new URL(url).pathname;
    const method = init.method ?? 'GET';
    calls.push({ method, path, body: init.body ? JSON.parse(init.body) : undefined, auth: init.headers?.Authorization });
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
    if (path === '/auth/login') return json({ token: 'tok' });
    if (path === '/applicants') return json([{ id: 'a1', name: 'One' }, { id: 'a2', name: 'Two' }]);
    if (path === '/products') return json([{ id: 'p1' }]);
    if (method === 'POST' && path === '/applications') {
      created++;
      if (created === failCreateAt) return json({ detail: 'This applicant already has an open application for this product.' }, 409);
      return json({ id: `app-${created}`, status: 'Referred' }, 201);
    }
    if (method === 'POST' && path.endsWith('/withdraw')) return json({ status: 'Withdrawn' });
    return json({ detail: 'unexpected' }, 404);
  };
  return { fetch, calls };
}
const quiet = { sleep: async () => {}, log: () => {} };

test('AC-S14A-21 parseArgs reads the count and refuses a missing or silly one', () => {
  assert.deepEqual(parseArgs(['--count', '60'], ENV), { count: 60, api: 'http://localhost:3001', allowRemote: false, book: false, keepOpen: false });
  assert.throws(() => parseArgs([], ENV), /--count/);
  assert.throws(() => parseArgs(['--count', '0'], ENV), /--count/);
  assert.throws(() => parseArgs(['--count', '99999'], ENV), /--count/);
  assert.throws(() => parseArgs(['--count', '5'], {}), /WALKTHROUGH_USER/);
});

test('AC-S14A-21 only a local API address is accepted without --allow-remote', () => {
  assert.equal(isLocal('http://localhost:3001'), true);
  assert.equal(isLocal('http://127.0.0.1:3001'), true);
  assert.equal(isLocal('https://whitebank-api.onrender.com'), false);
  assert.equal(isLocal('http://localhost.evil.example'), false);
  assert.throws(() => parseArgs(['--count', '5', '--api', 'https://api.example.com'], ENV), /--allow-remote/);
  assert.equal(parseArgs(['--count', '5', '--api', 'https://api.example.com', '--allow-remote'], ENV).allowRemote, true);
});

test('AC-S14A-21 a remote address creates nothing', async () => {
  const api = fakeApi();
  await assert.rejects(runWalkthrough({ api: 'https://api.example.com', count: 3, allowRemote: false, env: ENV, fetch: api.fetch, ...quiet }), /--allow-remote/);
  assert.equal(api.calls.length, 0);
});

test('AC-S14A-21 creates the requested applications through POST /applications as the loan officer and frees each applicant', async () => {
  const api = fakeApi();
  const result = await runWalkthrough({ api: 'http://localhost:3001', count: 4, allowRemote: false, env: ENV, fetch: api.fetch, ...quiet });
  assert.deepEqual(result, { created: 4, failed: 0 });
  const posts = api.calls.filter((c) => c.method === 'POST' && c.path === '/applications');
  assert.equal(posts.length, 4);
  assert.deepEqual(posts.map((p) => p.body.applicantId), ['a1', 'a2', 'a1', 'a2']);
  assert.ok(posts.every((p) => p.auth === 'Bearer tok' && p.body.productId === 'p1' && p.body.consents.length === 3));
  assert.equal(api.calls.filter((c) => c.path.endsWith('/withdraw')).length, 4);
  assert.ok(api.calls.every((c) => !['PUT', 'DELETE', 'PATCH'].includes(c.method)));
});

test('AC-S14A-21 --keep-open leaves the last application of each applicant open', async () => {
  const api = fakeApi();
  await runWalkthrough({ api: 'http://localhost:3001', count: 4, allowRemote: false, keepOpen: true, env: ENV, fetch: api.fetch, ...quiet });
  assert.equal(api.calls.filter((c) => c.path.endsWith('/withdraw')).length, 2);
});

test('AC-S14A-21 a refused creation is counted, not fatal, and the run goes on', async () => {
  const api = fakeApi({ failCreateAt: 2 });
  const result = await runWalkthrough({ api: 'http://localhost:3001', count: 3, allowRemote: false, env: ENV, fetch: api.fetch, ...quiet });
  assert.deepEqual(result, { created: 2, failed: 1 });
});

test('AC-S14A-21 it paces itself under the API rate limit', async () => {
  const api = fakeApi();
  const sleeps = [];
  let now = 0;
  await runWalkthrough({ api: 'http://localhost:3001', count: 400, allowRemote: false, env: ENV, fetch: api.fetch, sleep: async (ms) => { sleeps.push(ms); now += ms; }, now: () => now, log: () => {} });
  assert.ok(sleeps.length > 0, 'more than 500 calls in a minute must pause');
});
