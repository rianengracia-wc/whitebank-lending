import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE, apiBaseUrl } from '../../../../lib/server';

const ID = '[A-Za-z0-9-]{1,64}';
/** The only API routes the browser may reach through this proxy; sign-in goes through /api/session, never here. */
const ALLOWED: Record<string, RegExp> = {
  GET: new RegExp(
    `^(applicants|products|applications|applications/${ID}|applications/${ID}/(history|decision|loan|recommendation|compliance|consents|documents)|applications/${ID}/documents/${ID}/content|consent-records|queues/(referral|approval|booking-failed|booking-reconciliation|compliance)|reports/(funnel|turnaround|decision-mix|collections-performance)|collections/(overview|queue)|collections/cases/${ID}|override-reasons|tenant-config|holiday-calendar|rulesets|rulesets/${ID}|dev/booked-loans|dev/simulators)$`,
  ),
  PUT: new RegExp(`^(rulesets/${ID}|dev/simulators/(bureau|kyc_aml|core|delinquency_feed|virus_scan|ocr))$`),
  POST: new RegExp(
    `^(applications|applications/${ID}/(decision/replay|accept-offer|booking|booking/approve|booking/retry|recommendation|approval|decline|documents|withdraw|cancel|consents/[a-z_]{1,32}/(grant|revoke))|applications/${ID}/documents/${ID}/review|rulesets|rulesets/${ID}/(submit|approve|reject|rollback|test-run)|collections/feed/load|collections/cases/${ID}/contacts|dev/booked-loans/${ID}/missed-installments)$`,
  ),
};

function problem(status: number, title: string, detail: string, instance: string) {
  return NextResponse.json(
    { type: 'about:blank', title, status, detail, instance },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

/** Forwards to the API with the bearer token from the cookie; status and body pass through unchanged, and so does the total of a paged list. */
async function forward(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const instance = new URL(request.url).pathname;
  const allowed = ALLOWED[request.method];
  if (!allowed) return problem(405, 'Method Not Allowed', 'This method is not available here.', instance);
  if (!allowed.test(path.join('/'))) return problem(404, 'Not Found', 'That route is not available here.', instance);
  // A browser sends Origin on a cross-site change (POST or PUT); a different origin is never one of our own pages.
  const origin = request.headers.get('origin');
  if (request.method !== 'GET' && origin && origin !== new URL(request.url).origin)
    return problem(403, 'Forbidden', 'This request did not come from this site.', instance);
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const url = new URL(request.url);
  const headers: Record<string, string> = {};
  const contentType = request.headers.get('content-type');
  if (contentType) headers['Content-Type'] = contentType;
  const key = request.headers.get('idempotency-key');
  if (key) headers['Idempotency-Key'] = key;
  if (token) headers.Authorization = `Bearer ${token}`;

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  let res: Response;
  try {
    res = await fetch(`${apiBaseUrl()}/${path.join('/')}${url.search}`, {
      method: request.method,
      headers,
      body: hasBody ? await request.text() : undefined,
      cache: 'no-store',
    });
  } catch {
    return NextResponse.json(
      { type: 'about:blank', title: 'Bad Gateway', status: 502, detail: 'The service is not reachable. Try again.', instance: url.pathname },
      { status: 502, headers: { 'Content-Type': 'application/problem+json' } },
    );
  }
  const out: Record<string, string> = { 'Content-Type': res.headers.get('content-type') ?? 'application/json' };
  // A paged list states how many rows the caller may see; the browser needs it for the pager.
  const total = res.headers.get('x-total-count');
  if (total !== null) out['X-Total-Count'] = total;
  return new NextResponse(res.status === 204 ? null : await res.text(), { status: res.status, headers: out });
}

export { forward as GET, forward as POST, forward as PUT, forward as PATCH, forward as DELETE };
