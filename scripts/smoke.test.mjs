import test from 'node:test';
import assert from 'node:assert/strict';
import { createChecks, parseCookie, readTargets, runSmoke, waitUp } from './smoke.mjs';

test('readTargets names the missing setting and trims a trailing slash', () => {
  assert.throws(() => readTargets({ API_URL: 'https://api' }), /WEB_URL is not set/);
  assert.throws(() => readTargets({ WEB_URL: 'https://web' }), /API_URL is not set/);
  assert.deepEqual(readTargets({ WEB_URL: 'https://web/', API_URL: 'https://api//' }), { webUrl: 'https://web', apiUrl: 'https://api' });
});

test('parseCookie finds the session cookie among Set-Cookie values', () => {
  assert.equal(parseCookie(['other=1; Path=/', 'wb_session=abc.def; HttpOnly; Secure']), 'wb_session=abc.def');
  assert.equal(parseCookie(['wb_session=; Max-Age=0']), null);
  assert.equal(parseCookie(undefined), null);
});

test('a failed check prints its step and message, skips the rest of its flow and keeps other flows running', async () => {
  const lines = [];
  const { check, failures } = createChecks((l) => lines.push(l));
  await check('F1', 'one', async () => {});
  await check('F1', 'two', async () => {
    throw new Error('POST /x answered 500 boom');
  });
  await check('F1', 'three', async () => {});
  await check('F2', 'other flow', async () => {});
  assert.equal(failures(), 1);
  assert.deepEqual(lines, ['ok    F1: one', 'FAIL  F1: two - POST /x answered 500 boom', 'skip  F1: three', 'ok    F2: other flow']);
});

test('waitUp succeeds when the third try answers, and gives up after its bound', async () => {
  let n = 0;
  const fetch = async () => {
    n++;
    if (n < 3) throw new Error('refused');
    return { status: 200 };
  };
  assert.equal(await waitUp({ fetch, sleep: async () => {}, url: 'http://x' }), 3);
  let now = 0;
  const realNow = Date.now;
  Date.now = () => now;
  try {
    await assert.rejects(waitUp({ fetch: async () => ({ status: 503 }), sleep: async (ms) => void (now += ms), url: 'http://x', timeoutMs: 12_000, intervalMs: 5000 }), /did not come up within 12 s/);
  } finally {
    Date.now = realNow;
  }
});

test('runSmoke exits 1 when the API is unhealthy, naming the step, and does not walk the flows', async () => {
  const lines = [];
  const fetch = async (url) => {
    if (url.endsWith('/health')) return { status: 200, json: async () => ({ status: 'degraded', database: 'down' }) };
    return { status: 404, ok: false, headers: { get: () => null, getSetCookie: () => [] }, text: async () => '', json: async () => ({ detail: 'nope' }) };
  };
  const code = await runSmoke({ webUrl: 'http://web', apiUrl: 'http://api', password: 'x', fetch, sleep: async () => {}, log: (l) => lines.push(l) });
  assert.equal(code, 1);
  assert.match(lines[0], /^FAIL {2}setup: API wakes and answers \/health - health is/);
  assert.ok(lines.some((l) => /skip {2}setup: paolo signs in/.test(l)));
  assert.ok(lines.some((l) => /Setup failed; the flows were not run/.test(l)));
  assert.ok(!lines.some((l) => /F1:/.test(l)));
  assert.ok(!lines.join('\n').includes('Demo#2026'));
});
