import * as React from 'react';
import { render, type RenderResult } from '@testing-library/react';
import { vi, type Mock } from 'vitest';
import type {
  ApplicationDto,
  DecisionDto,
  HistoryEntryDto,
  LoanDto,
  ProblemDetails,
  Role,
  UserDto,
} from '@whitebank/core/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DEFAULT_TENANT_SETTINGS, SIMULATOR_NAMES, type TenantSettingsDto } from '@whitebank/core/shared';
import { TenantProvider } from './lib/shared/tenant-context';
import { UserProvider } from './lib/shared/user-context';

export const router: Record<'push' | 'replace' | 'refresh', Mock> = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
export const nav = { pathname: '/applications' };

export const USERS: Record<Role, UserDto> = {
  loan_officer: { id: 'u1', username: 'paolo', fullName: 'Paolo Tan', role: 'loan_officer' },
  approver: { id: 'u2', username: 'rina', fullName: 'Rina Aquino', role: 'approver' },
  loan_ops: { id: 'u3', username: 'marco', fullName: 'Marco Bautista', role: 'loan_ops' },
  loan_ops_supervisor: { id: 'u4', username: 'ella', fullName: 'Ella Reyes', role: 'loan_ops_supervisor' },
  compliance: { id: 'u5', username: 'diane', fullName: 'Diane Yu', role: 'compliance' },
  demo_operator: { id: 'u6', username: 'demo', fullName: 'Demo Operator', role: 'demo_operator' },
  credit_risk_manager: { id: 'u7', username: 'celia', fullName: 'Celia Ortiz', role: 'credit_risk_manager' },
  tenant_admin: { id: 'u8', username: 'leo', fullName: 'Leo Santiago', role: 'tenant_admin' },
  collections: { id: 'u9', username: 'jun', fullName: 'Jun Ramos', role: 'collections' },
};

/** A fresh query cache and no retries, so one test never sees another's data and a failure shows at once. */
export function withQueries(ui: React.ReactElement): React.ReactElement {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return <QueryClientProvider client={client}>{ui}</QueryClientProvider>;
}

export function renderAs(role: Role, ui: React.ReactElement, tenant: TenantSettingsDto = DEFAULT_TENANT_SETTINGS): RenderResult {
  return render(withQueries(<TenantProvider settings={tenant}><UserProvider user={USERS[role]}>{ui}</UserProvider></TenantProvider>));
}

export const application = (over: Partial<ApplicationDto> = {}): ApplicationDto => ({
  id: 'app-1',
  applicantId: 'ap-1',
  applicantName: 'Maria Santos',
  productId: 'pr-1',
  amount: '150000.00',
  tenorMonths: 24,
  annualRate: '12.00',
  status: 'Auto-approved',
  ruleSetVersion: 'v1',
  consents: [],
  createdAt: '2026-11-28T01:00:00.000Z',
  createdBy: 'Paolo Tan',
  offerAcceptedAt: null,
  offerAcceptedBy: null,
  offer: null,
  referral: null,
  recommendation: null,
  approval: null,
  authorityLimit: null,
  readOnly: false,
  bookingFailure: null,
  closure: null,
  simulated: true,
  ...over,
});

export const approvedDecision: DecisionDto = {
  id: 'd1',
  applicationId: 'app-1',
  ruleSetVersion: 'v1',
  scorecardVersion: 'v1',
  outcome: 'auto_approve',
  score: 742,
  grade: 'A',
  band: 'approve',
  ruleResults: [],
  factorPoints: [],
  inputs: {
    applicantName: 'Maria Santos',
    age: 36,
    monthlyIncome: '90000.00',
    employmentYears: 5,
    bureau: { file: 'full', monthlyObligations: '16200.00', delinquencies12m: 0, creditHistoryYears: 6, existingDefault: false },
    kycCleared: true,
    bureauConsulted: true,
    kycConsulted: true,
  },
  reasonCodes: [{ code: 'R-APPROVE', staffText: 'Score in the approval band', borrowerText: 'Approved' }],
  simulated: true,
  createdAt: '2026-11-28T01:00:01.000Z',
};

export const history: HistoryEntryDto[] = [
  {
    id: 'h1',
    applicationId: 'app-1',
    actorType: 'user',
    actorName: 'Paolo Tan',
    action: 'Submitted',
    fromStatus: null,
    toStatus: 'Submitted',
    note: null,
    simulated: false,
    createdAt: '2026-11-28T01:00:00.000Z',
  },
  {
    id: 'h2',
    applicationId: 'app-1',
    actorType: 'system',
    actorName: 'System',
    action: 'Decided',
    fromStatus: 'Submitted',
    toStatus: 'Auto-approved',
    note: null,
    simulated: true,
    createdAt: '2026-11-28T01:00:01.000Z',
  },
];

export const loan: LoanDto = {
  accountNumber: 'LN-0000001',
  principal: '150000.00',
  tenorMonths: 24,
  annualRate: '12.00',
  totalInterest: '19464.49',
  totalPaid: '169464.49',
  schedule: [
    { number: 1, instalment: '7061.02', interest: '1500.00', principal: '5561.02', balance: '144438.98' },
    { number: 2, instalment: '7061.02', interest: '1444.39', principal: '5616.63', balance: '138822.35' },
  ],
  disbursement: { id: 'ds1', amount: '150000.00', status: 'Disbursed', simulated: true },
  simulated: true,
};

export function problem(status: number, detail: string, errors?: ProblemDetails['errors']): ProblemDetails {
  return { type: 'about:blank', title: 'Error', status, detail, instance: '/x', errors };
}

type Reply = unknown | { __status: number; body: unknown };
export const fail = (status: number, body: unknown): Reply => ({ __status: status, body });

/** Routes every test gets unless it sets its own: a second request on an existing page must not add an alert to tests that never asked for it (AGENTS.md). */
const DEFAULT_ROUTES: Record<string, Reply> = {
  'GET /dev/simulators': Object.fromEntries(SIMULATOR_NAMES.map((n) => [n, { mode: 'off', remaining: null }])),
  'GET /queues/booking-reconciliation': { simulated: true, basis: '', generatedAt: '2026-11-30T00:00:00.000Z', checked: 0, consistent: 0, mismatches: [], failed: { total: 0, stillFailed: 0, bookedAfterRetry: 0, rows: [] } },
};

/** The query parameters a list is paged and filtered by (S14a); a test keys its route without them. */
const PAGING = /^(limit|offset)=/;
const FILTER = /^(status|order)=/;
const without = (path: string, drop: RegExp[]) => {
  const [base, query = ''] = path.split('?');
  const kept = query.split('&').filter((q) => q && !drop.some((d) => d.test(q)));
  return kept.length ? `${base}?${kept.join('&')}` : base;
};

/**
 * Stubs fetch with `METHOD /path` routes (paths without the /api/bff prefix) and records every call under its key without
 * `limit` and `offset`. A call is answered by the route with that exact key, else without the paging parameters, else without
 * `status` and `order` too; for an array reply the `status`, `offset` and `limit` of the call are then applied and `X-Total-Count` is set,
 * so a screen that pages reads the same list the API would give (S14a). Precedence: a route keyed with the exact URL is served
 * as given (no paging applied); one keyed without limit/offset is paged; one keyed without `status` as well is also filtered.
 */
export function mockApi(given: Record<string, Reply | (() => Reply)>) {
  const routes = { ...DEFAULT_ROUTES, ...given };
  const calls: { key: string; url: string; init?: RequestInit; headers: Headers }[] = [];
  const impl = vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.replace(/^\/api\/bff/, '');
    const method = init?.method ?? 'GET';
    const key = `${method} ${without(path, [PAGING])}`;
    calls.push({ key, url: path, init, headers: new Headers(init?.headers) });
    const loose = `${method} ${without(path, [PAGING, FILTER])}`;
    const hit = `${method} ${path}` in routes ? `${method} ${path}` : key in routes ? key : loose;
    const route = routes[hit];
    if (route === undefined) return new Response(JSON.stringify(problem(404, `No route ${key}`)), { status: 404 });
    const reply = typeof route === 'function' ? (route as () => Reply)() : route;
    const failed = reply && typeof reply === 'object' && '__status' in reply;
    const f = reply as { __status: number; body: unknown };
    const status = failed ? f.__status : 200;
    let body = failed ? f.body : reply;
    const headers: Record<string, string> = {};
    const params = new URLSearchParams(path.split('?')[1] ?? '');
    if (!failed && Array.isArray(body) && hit !== `${method} ${path}` && (params.has('limit') || params.has('offset') || params.has('status'))) {
      let rows = body as { status?: string }[];
      if (params.has('status') && hit === loose && loose !== key) rows = rows.filter((r) => r.status === params.get('status'));
      const offset = Number(params.get('offset') ?? 0);
      const limit = params.has('limit') ? Number(params.get('limit')) : rows.length;
      body = rows.slice(offset, offset + limit);
      if (params.has('limit')) headers['X-Total-Count'] = String(rows.length);
    }
    return new Response(JSON.stringify(body), { status, headers });
  });
  vi.stubGlobal('fetch', impl);
  return { calls, sent: (key: string) => calls.filter((c) => c.key === key) };
}
