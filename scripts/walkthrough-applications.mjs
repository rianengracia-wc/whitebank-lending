// Walkthrough helper, not a seeder: `WALKTHROUGH_USER=<loan officer> WALKTHROUGH_PASSWORD=<pw> node scripts/walkthrough-applications.mjs --count 60`
// creates applications through the public API (POST /applications as the loan officer) so a list can be shown over several pages.
// The API allows one open application per applicant and product, so each new application is withdrawn at once (POST .../withdraw)
// and the next can be made; `--keep-open` leaves the last one of each applicant open. It never touches the database, refuses a
// non-local API address without `--allow-remote`, and stays under the API rate limit. Booked loans and the Booking queue's Booked
// group are filled by running scripts/smoke.mjs repeatedly (each run books two loans).
import { pathToFileURL } from 'node:url';

const CONSENTS = ['credit_check', 'data_processing', 'terms'];
const AMOUNT = '50000.00';
const TENOR_MONTHS = 12;
const MAX_COUNT = 5000;
/** The API allows 600 requests a minute per address; stay well under it. */
const CALLS_PER_MINUTE = 450;
const WINDOW_MS = 60_000;

export function isLocal(url) {
  try {
    const host = new URL(url).hostname;
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  } catch {
    return false;
  }
}

export function parseArgs(argv, env) {
  const flag = (name) => argv.includes(name);
  const value = (name) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const count = Number(value('--count'));
  if (!Number.isInteger(count) || count < 1 || count > MAX_COUNT) throw new Error(`--count must be a whole number from 1 to ${MAX_COUNT}`);
  for (const name of ['WALKTHROUGH_USER', 'WALKTHROUGH_PASSWORD']) if (!(env[name] ?? '').trim()) throw new Error(`${name} is not set`);
  const api = (value('--api') ?? env.WALKTHROUGH_API_URL ?? 'http://localhost:3001').replace(/\/+$/, '');
  const allowRemote = flag('--allow-remote');
  if (!isLocal(api) && !allowRemote) throw new Error(`${api} is not a local address; pass --allow-remote to use it`);
  return { count, api, allowRemote, keepOpen: flag('--keep-open') };
}

export async function runWalkthrough({
  api,
  count,
  allowRemote = false,
  keepOpen = false,
  env,
  fetch = globalThis.fetch,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  now = () => Date.now(),
  log = console.log,
}) {
  if (!isLocal(api) && !allowRemote) throw new Error(`${api} is not a local address; pass --allow-remote to use it`);
  const stamps = [];
  /** One API call, paced so no minute holds more than CALLS_PER_MINUTE of them. */
  const call = async (method, path, token, body) => {
    while (stamps.length && now() - stamps[0] >= WINDOW_MS) stamps.shift();
    if (stamps.length >= CALLS_PER_MINUTE) {
      await sleep(WINDOW_MS - (now() - stamps[0]) + 1);
      while (stamps.length && now() - stamps[0] >= WINDOW_MS) stamps.shift();
    }
    stamps.push(now());
    const res = await fetch(`${api}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      // not JSON
    }
    return { ok: res.ok, status: res.status, json };
  };

  const login = await call('POST', '/auth/login', null, { username: env.WALKTHROUGH_USER, password: env.WALKTHROUGH_PASSWORD });
  if (!login.ok) throw new Error(`sign-in failed (${login.status})`);
  const token = login.json?.token;
  if (!token) throw new Error('sign-in answered without a token');
  const applicants = (await call('GET', '/applicants', token)).json ?? [];
  const product = ((await call('GET', '/products', token)).json ?? [])[0];
  if (applicants.length === 0 || !product) throw new Error('the API has no applicants or products to use');

  let created = 0;
  let failed = 0;
  for (let i = 0; i < count; i++) {
    const applicant = applicants[i % applicants.length];
    const res = await call('POST', '/applications', token, { applicantId: applicant.id, productId: product.id, amount: AMOUNT, tenorMonths: TENOR_MONTHS, consents: CONSENTS });
    if (!res.ok) {
      failed++;
      log(`failed ${i + 1}/${count}: ${res.json?.detail ?? res.status}`);
      continue;
    }
    created++;
    const last = i >= count - applicants.length;
    if (!(keepOpen && last)) await call('POST', `/applications/${res.json.id}/withdraw`, token, { reason: 'Walkthrough data' });
    if ((i + 1) % 25 === 0) log(`${i + 1}/${count}`);
  }
  log(`created ${created}, failed ${failed}`);
  return { created, failed };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    const args = parseArgs(process.argv.slice(2), process.env);
    const { failed } = await runWalkthrough({ ...args, env: process.env });
    process.exit(failed > 0 ? 1 : 0);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
