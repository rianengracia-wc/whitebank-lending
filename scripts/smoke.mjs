// Post-deploy smoke test: `WEB_URL=<console> API_URL=<api> node scripts/smoke.mjs`.
// Waits for both sides to wake, then signs in as each role through the console (the same-origin /api/session and
// /api/bff routes a browser uses) and walks F1 (Maria), F2 (Joel) and F6 (Ramon). One line per check; exit 1 on any failure.
// Each run creates three applications; the next run is allowed because Maria and Joel end Booked and Ramon Declined.
import { pathToFileURL } from 'node:url';
import { randomBytes } from 'node:crypto';

// Seed ids (packages/base/src/seed-data.ts) and the acceptance-criteria facts the walk asserts. Change them here only.
const PRODUCT = '1a000000-0000-4000-8000-000000000001';
const CONSENTS = ['credit_check', 'data_processing', 'terms'];
const PEOPLE = {
  maria: { applicantId: '1d000000-0000-4000-8000-000000000001', amount: '150000.00', tenorMonths: 24, status: 'Auto-approved', loan: { principal: '150000.00', rows: 24 } },
  joel: { applicantId: '1d000000-0000-4000-8000-000000000002', amount: '200000.00', tenorMonths: 36, status: 'Referred', loan: { principal: '120000.00', rows: 36 } },
  ramon: { applicantId: '1d000000-0000-4000-8000-000000000003', amount: '50000.00', tenorMonths: 12, status: 'Declined' },
};
const COUNTER_OFFER = { decision: 'counter_offer', amount: '120000.00', tenorMonths: 36, reasonCode: 'OV_MITIGATING_FACTORS', rationale: 'Stable employment and a clean repayment record.' };
const ROLES = { paolo: 'loan_officer', rina: 'approver', marco: 'loan_ops', ella: 'loan_ops_supervisor', diane: 'compliance', demo: 'demo_operator' };
const WAKE_TIMEOUT_MS = 120_000;
const CALL_TIMEOUT_MS = 30_000;

export function readTargets(env) {
  const need = (name) => {
    const v = (env[name] ?? '').trim();
    if (!v) throw new Error(`${name} is not set`);
    return v.replace(/\/+$/, '');
  };
  return { webUrl: need('WEB_URL'), apiUrl: need('API_URL') };
}

/** The value of the named cookie from a list of Set-Cookie header values, as `name=value`, or null. */
export function parseCookie(setCookies, name = 'wb_session') {
  for (const c of setCookies ?? []) {
    const first = c.split(';')[0].trim();
    if (first.startsWith(`${name}=`) && first.length > name.length + 1) return first;
  }
  return null;
}

/** Records one line per check; after a failure the rest of that flow is skipped. */
export function createChecks(log = console.log) {
  let failures = 0;
  const broken = new Set();
  return {
    async check(flow, step, fn) {
      if (broken.has(flow)) return void log(`skip  ${flow}: ${step}`);
      try {
        await fn();
        log(`ok    ${flow}: ${step}`);
      } catch (e) {
        failures++;
        broken.add(flow);
        log(`FAIL  ${flow}: ${step} - ${e.message}`);
      }
    },
    failures: () => failures,
  };
}

/** Polls until `ok(response)` or the time is up (a free service can take about a minute to wake). */
export async function waitUp({ fetch, sleep, url, ok = (r) => r.status === 200, timeoutMs = WAKE_TIMEOUT_MS, intervalMs = 5000 }) {
  const deadline = Date.now() + timeoutMs;
  for (let attempt = 1; ; attempt++) {
    try {
      if (ok(await fetch(url, { redirect: 'manual' }))) return attempt;
    } catch {
      // not reachable yet
    }
    if (Date.now() + intervalMs > deadline) throw new Error(`${url} did not come up within ${Math.round(timeoutMs / 1000)} s`);
    await sleep(intervalMs);
  }
}

const is2xx = (s) => s >= 200 && s < 300;
const detailOf = (body) => (body && typeof body === 'object' && body.detail) || (typeof body === 'string' ? body.slice(0, 120) : '');

export async function runSmoke({ webUrl, apiUrl, password, fetch = globalThis.fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), log = console.log }) {
  const runId = randomBytes(3).toString('hex');
  const { check, failures } = createChecks(log);
  const sessions = {};

  /** One call through the console; returns { status, body }. Never prints the cookie. */
  const call = async (user, method, path, body, headers = {}) => {
    const res = await fetch(`${webUrl}${path}`, {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(user ? { Cookie: sessions[user] } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let parsed = text;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      // not JSON
    }
    return { status: res.status, body: parsed };
  };
  const expectOk = async (user, method, path, body, headers) => {
    const r = await call(user, method, path, body, headers);
    if (!is2xx(r.status)) throw new Error(`${method} ${path} answered ${r.status} ${detailOf(r.body)}`.trim());
    return r.body;
  };
  const expectStatus = async (user, method, path, status) => {
    const r = await call(user, method, path);
    if (r.status !== status) throw new Error(`${method} ${path} answered ${r.status}, expected ${status}`);
  };

  await check('setup', 'API wakes and answers /health', async () => {
    await waitUp({ fetch, sleep, url: `${apiUrl}/health` });
    const h = await (await fetch(`${apiUrl}/health`)).json();
    if (h.status !== 'ok' || h.database !== 'up') throw new Error(`health is ${JSON.stringify(h)}`);
  });
  await check('setup', 'console wakes and serves /login', () => waitUp({ fetch, sleep, url: `${webUrl}/login` }));
  for (const [user, role] of Object.entries(ROLES)) {
    await check('setup', `${user} signs in as ${role}`, async () => {
      const res = await fetch(`${webUrl}/api/session`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password }), signal: AbortSignal.timeout(CALL_TIMEOUT_MS) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`sign-in answered ${res.status} ${detailOf(body)}`.trim());
      if (body.user?.role !== role) throw new Error(`role is ${body.user?.role}`);
      const cookie = parseCookie(res.headers.getSetCookie?.() ?? []);
      if (!cookie) throw new Error('no session cookie was set');
      sessions[user] = cookie;
    });
  }
  await check('setup', 'an unsigned caller is sent to /login', async () => {
    const r = await fetch(`${webUrl}/api/bff/applications`, { redirect: 'manual' });
    const to = r.headers.get('location') ?? '';
    if (![301, 302, 303, 307, 308].includes(r.status) || !to.includes('/login')) throw new Error(`answered ${r.status} (is Vercel sign-in protection still on?)`);
  });
  await check('setup', 'loan operations is refused an officer-only route (403)', () => expectStatus('marco', 'GET', '/api/bff/products', 403));

  // Nothing below can work without a live API and six sessions, so say so once instead of failing every flow.
  if (failures()) {
    log('\nSetup failed; the flows were not run.');
    return 1;
  }

  const create = async (who) => {
    const p = PEOPLE[who];
    const r = await call('paolo', 'POST', '/api/bff/applications', { applicantId: p.applicantId, productId: PRODUCT, amount: p.amount, tenorMonths: p.tenorMonths, consents: CONSENTS });
    if (r.status === 409) throw new Error(`an earlier run left an open application for ${who}: ${detailOf(r.body)}`);
    if (r.status !== 201) throw new Error(`create answered ${r.status} ${detailOf(r.body)}`.trim());
    if (r.body.status !== p.status) throw new Error(`status is ${r.body.status}, expected ${p.status}`);
    return r.body.id;
  };
  const book = async (flow, id) => {
    await check(flow, 'loan officer accepts the offer', () => expectOk('paolo', 'POST', `/api/bff/applications/${id}/accept-offer`));
    await check(flow, 'loan operations prepares the booking', () => expectOk('marco', 'POST', `/api/bff/applications/${id}/booking`));
    await check(flow, 'the supervisor approves the booking', () => expectOk('ella', 'POST', `/api/bff/applications/${id}/booking/approve`, undefined, { 'Idempotency-Key': `smoke-${runId}-${flow}` }));
  };
  const loanIs = (flow, id, want) =>
    check(flow, `loan is ${want.principal} over ${want.rows} rows and the case is Booked`, async () => {
      const loan = await expectOk('ella', 'GET', `/api/bff/applications/${id}/loan`);
      if (loan.principal !== want.principal || loan.schedule?.length !== want.rows || !loan.accountNumber) throw new Error(`principal ${loan.principal}, ${loan.schedule?.length} rows`);
      const app = await expectOk('paolo', 'GET', `/api/bff/applications/${id}`);
      if (app.status !== 'Booked') throw new Error(`status is ${app.status}`);
    });
  const inQueue = (user, queue, id) =>
    async () => {
      const rows = await expectOk(user, 'GET', `/api/bff/queues/${queue}`);
      if (!rows.some((r) => r.applicationId === id)) throw new Error(`not in the ${queue} queue`);
    };

  let id;
  await check('F1', 'Maria is auto-approved', async () => void (id = await create('maria')));
  await book('F1', id);
  await loanIs('F1', id, PEOPLE.maria.loan);

  await check('F2', 'Joel is referred', async () => void (id = await create('joel')));
  await check('F2', 'the referral is in the loan officer queue', inQueue('paolo', 'referral', id));
  await check('F2', 'the loan officer recommends a counter-offer', () => expectOk('paolo', 'POST', `/api/bff/applications/${id}/recommendation`, COUNTER_OFFER));
  await check('F2', 'the case is in the approver queue', inQueue('rina', 'approval', id));
  await check('F2', 'the approver approves', () => expectOk('rina', 'POST', `/api/bff/applications/${id}/approval`));
  await book('F2', id);
  await loanIs('F2', id, PEOPLE.joel.loan);

  await check('F6', 'Ramon is declined', async () => void (id = await create('ramon')));
  await check('F6', 'the case is in the Compliance queue', inQueue('diane', 'compliance', id));
  await check('F6', 'Compliance opens the detail', () => expectOk('diane', 'GET', `/api/bff/applications/${id}/compliance`));
  await check('F6', 'the loan officer is refused the detail (403)', () => expectStatus('paolo', 'GET', `/api/bff/applications/${id}/compliance`, 403));
  await check('F6', 'the case is read-only', async () => {
    const app = await expectOk('paolo', 'GET', `/api/bff/applications/${id}`);
    if (app.readOnly !== true) throw new Error('readOnly is not true');
  });

  const n = failures();
  log(n ? `\n${n} check(s) failed.` : '\nAll checks passed.');
  return n === 0 ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let targets;
  try {
    targets = readTargets(process.env);
  } catch (e) {
    console.error(`${e.message}. Usage: WEB_URL=<console url> API_URL=<api url> node scripts/smoke.mjs`);
    process.exit(1);
  }
  runSmoke({ ...targets, password: process.env.SMOKE_PASSWORD ?? 'Demo#2026' }).then(
    (code) => process.exit(code),
    (e) => {
      console.error(`Smoke test stopped: ${e.message}`);
      process.exit(1);
    },
  );
}
