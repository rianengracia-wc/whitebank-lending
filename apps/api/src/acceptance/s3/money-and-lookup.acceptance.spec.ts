/**
 * S3 acceptance: invalid input.
 * Covers: AC-S3-25 (Must: money format on the application and on the recommendation amount),
 *         AC-S3-28 (Should: unknown applicant, unknown id, malformed id on reads and actions).
 */
import { randomUUID } from 'node:crypto';
import { PROBLEM, S3Ctx, applicationBody, applicationCount, boot3, call, failedBooking, fieldsOf, fixture, itDb, joelReferred, newApplicant, recBody, recommend, shutdown, statusOf } from './s3-support';

describe('S3 acceptance: money format and unknown ids', () => {
  let ctx: S3Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot3();
  });
  afterAll(() => shutdown(ctx));

  const BAD_AMOUNTS: [string, unknown][] = [
    ['a JSON number', 150000],
    ['a JSON decimal number', 150000.5],
    ['a comma string', '150,000.00'],
    ['an exponent string', '1e5'],
    ['letters', 'abc'],
    ['a hex string', '0x10'],
    ['three decimals', '150000.001'],
    ['a negative amount', '-150000.00'],
    ['a negative number', -150000],
    ['zero', '0.00'],
    ['a zero string', '0'],
    ['a zero number', 0],
  ];

  for (const [label, amount] of BAD_AMOUNTS) {
    itDb(`AC-S3-25 an application amount that is ${label} is 422 problem+json naming "amount", and nothing is created`, async () => {
      const applicantId = await newApplicant(ctx);
      const before = await applicationCount(ctx);
      const res = await call(ctx, 'post', '/applications', ctx.tokens.paolo, applicationBody(applicantId, { amount }));
      expect(res.status).toBe(422);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(res.body.status).toBe(422);
      expect(typeof res.body.type).toBe('string');
      expect(typeof res.body.title).toBe('string');
      expect(typeof res.body.detail).toBe('string');
      expect(fieldsOf(res.body)).toContain('amount');
      expect(await applicationCount(ctx)).toBe(before);
    });
  }

  itDb('AC-S3-25 a whole-number string "150000" (valid, at most two decimals) is accepted', async () => {
    const res = await call(ctx, 'post', '/applications', ctx.tokens.paolo, applicationBody(await newApplicant(ctx), { amount: '150000' }));
    expect([200, 201]).toContain(res.status);
  });

  itDb('AC-S3-25 a recommendation amount as a number, non-decimal, negative, zero or with three decimals is 422 naming "amount", and nothing is stored', async () => {
    const app = await joelReferred(ctx);
    for (const amount of [120000, '120000.555', '1e5', 'abc', '-120000.00', '0.00']) {
      const res = await recommend(ctx, app.id, recBody({ amount }));
      expect(res.status).toBe(422);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(fieldsOf(res.body)).toContain('amount');
    }
    expect(await ctx.ds.query(`SELECT count(*)::int AS n FROM recommendations WHERE application_id = $1`, [app.id])).toEqual([{ n: 0 }]);
    expect(await statusOf(ctx, app.id)).toBe('Referred');
  });

  // ---- AC-S3-28 ----
  itDb('AC-S3-28 an application for an unknown applicant is 404 or 422 on "applicantId", and nothing is created', async () => {
    const before = await applicationCount(ctx);
    const res = await call(ctx, 'post', '/applications', ctx.tokens.paolo, applicationBody(randomUUID()));
    expect([404, 422]).toContain(res.status);
    if (res.status === 422) expect(fieldsOf(res.body)).toContain('applicantId');
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(await applicationCount(ctx)).toBe(before);
  });

  const UNKNOWN = randomUUID();
  const reads = (id: string): [string, 'paolo' | 'diane', string][] => [
    ['case', 'paolo', `/applications/${id}`],
    ['history', 'paolo', `/applications/${id}/history`],
    ['decision', 'paolo', `/applications/${id}/decision`],
    ['loan', 'paolo', `/applications/${id}/loan`],
    ['recommendation', 'paolo', `/applications/${id}/recommendation`],
    ['compliance detail', 'diane', `/applications/${id}/compliance`],
  ];
  for (const [label, user, path] of reads(UNKNOWN)) {
    itDb(`AC-S3-28 an unknown application id on the ${label} read is 404 problem+json`, async () => {
      const res = await call(ctx, 'get', path, ctx.tokens[user]);
      expect(res.status).toBe(404);
      expect(res.headers['content-type']).toMatch(PROBLEM);
    });
  }

  type Act = [string, 'paolo' | 'rina' | 'marco' | 'ella', string, unknown, Record<string, string>];
  const actions = (id: string): Act[] => [
    ['accept-offer', 'paolo', `/applications/${id}/accept-offer`, undefined, {}],
    ['recommendation', 'paolo', `/applications/${id}/recommendation`, recBody(), {}],
    ['approval', 'rina', `/applications/${id}/approval`, {}, {}],
    ['decline', 'rina', `/applications/${id}/decline`, { reasonCode: 'OV_OTHER', rationale: 'A long enough rationale' }, {}],
    ['prepare booking', 'marco', `/applications/${id}/booking`, undefined, {}],
    ['approve booking', 'ella', `/applications/${id}/booking/approve`, undefined, { 'Idempotency-Key': 'k-unknown' }],
    ['retry booking', 'marco', `/applications/${id}/booking/retry`, undefined, {}],
  ];
  for (const [label, user, path, body, headers] of actions(UNKNOWN)) {
    itDb(`AC-S3-28 ${label} on an unknown application id is 404 and creates nothing`, async () => {
      const before = await applicationCount(ctx);
      const res = await call(ctx, 'post', path, ctx.tokens[user], body, headers);
      expect(res.status).toBe(404);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(await applicationCount(ctx)).toBe(before);
    });
  }

  itDb('AC-S3-28 a malformed id ("not-an-id") opens as 404 with a readable message, not 500', async () => {
    const res = await call(ctx, 'get', '/applications/not-an-id', ctx.tokens.paolo);
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(typeof res.body.detail).toBe('string');
    expect(res.body.detail.length).toBeGreaterThan(0);
    expect(JSON.stringify(res.body)).not.toMatch(/QueryFailed|syntax|typeorm|at .*\.ts/i);
  });

  for (const [label, user, path] of reads('not-an-id')) {
    itDb(`AC-S3-28 a malformed id on the ${label} read is 404, never 500`, async () => {
      expect((await call(ctx, 'get', path, ctx.tokens[user])).status).toBe(404);
    });
  }
  for (const [label, user, path, body, headers] of actions('not-an-id')) {
    itDb(`AC-S3-28 ${label} on a malformed id is 404 or 422, never 500, and creates nothing`, async () => {
      const before = await applicationCount(ctx);
      const res = await call(ctx, 'post', path, ctx.tokens[user], body, headers);
      expect([404, 422]).toContain(res.status);
      expect(await applicationCount(ctx)).toBe(before);
    });
  }

  itDb('AC-S3-28 an unknown-id action leaves real cases untouched', async () => {
    const id = await fixture(ctx, 'Referred');
    const failed = await failedBooking(ctx);
    await call(ctx, 'post', `/applications/${randomUUID()}/booking/retry`, ctx.tokens.marco);
    expect(await statusOf(ctx, id)).toBe('Referred');
    expect(await statusOf(ctx, failed)).toBe('Booking failed');
  });
});
