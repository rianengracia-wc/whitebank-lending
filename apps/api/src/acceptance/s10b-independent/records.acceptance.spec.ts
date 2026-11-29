import type { ConsentRecordsDto } from '@whitebank/core';
import { S3Ctx, REASON, boot3, call, created, fieldsOf, grant, itDb, newApplicant, ok, revoke, shutdown, testing } from './s10b-support';

describe('S10b independent acceptance: Compliance consent records', () => {
  let ctx: S3Ctx;
  beforeAll(async () => { ctx = await boot3(); }, 60_000);
  afterAll(() => shutdown(ctx));

  const list = (query = '', user: keyof S3Ctx['tokens'] = 'diane') => call(ctx, 'get', `/consent-records${query}`, ctx.tokens[user]);
  const records = async (query = '') => {
    const res = await list(query);
    expect(res.status).toBe(200);
    return res.body as ConsentRecordsDto;
  };

  itDb('AC-S10B-26 lists consent records across cases, newest change first, filterable, with a total', async () => {
    const a = await created(ctx, await newApplicant(ctx, undefined, 'Alpha Applicant'));
    const b = await created(ctx, await newApplicant(ctx, undefined, 'Bravo Applicant'));
    const c = await created(ctx, await newApplicant(ctx, undefined, 'Charlie Applicant'));
    expect(ok((await grant(ctx, a.id, 'marketing')).status)).toBe(true);
    expect(ok((await revoke(ctx, b.id, 'data_processing', REASON)).status)).toBe(true);
    const mine = new Set([a.id, b.id, c.id]);

    const all = await records();
    const own = all.records.filter((r) => mine.has(r.applicationId));
    // three F1 consents each plus the granted marketing consent; "not given" is not a record
    expect(own).toHaveLength(10);
    expect(own.some((r) => (r.status as string) === 'not_given')).toBe(false);
    expect(all.total).toBeGreaterThanOrEqual(own.length);
    for (const r of own) {
      expect(r).toMatchObject({ applicationId: expect.any(String), applicantName: expect.any(String), type: expect.any(String), termsVersion: 'v3.2', channel: 'staff' });
      expect(['active', 'revoked']).toContain(r.status);
      expect(Date.parse(r.changedAt)).not.toBeNaN();
      expect(r.changedBy).toEqual(expect.any(String));
    }
    expect(own.filter((r) => r.applicationId === b.id).every((r) => r.applicantName === 'Bravo Applicant')).toBe(true);
    const revoked = own.find((r) => r.applicationId === b.id && r.type === 'data_processing')!;
    expect(revoked).toMatchObject({ status: 'revoked', reason: REASON });
    expect(own.find((r) => r.applicationId === b.id && r.type === 'credit_check')!.status).toBe('active');
    // newest change first
    const times = all.records.map((r) => Date.parse(r.changedAt));
    expect(times).toEqual([...times].sort((x, y) => y - x));
    expect(all.records[0]).toMatchObject({ applicationId: b.id, type: 'data_processing', status: 'revoked' });

    // filters
    const byStatus = await records('?status=revoked');
    expect(byStatus.records.length).toBeGreaterThan(0);
    expect(byStatus.records.every((r) => r.status === 'revoked')).toBe(true);
    expect(byStatus.total).toBe(byStatus.records.length);
    expect(byStatus.records.some((r) => r.applicationId === b.id && r.type === 'data_processing')).toBe(true);
    const byType = await records('?type=marketing');
    expect(byType.records.every((r) => r.type === 'marketing')).toBe(true);
    expect(byType.records.map((r) => r.applicationId)).toContain(a.id);
    expect(byType.total).toBe(byType.records.length);
    const both = await records('?type=data_processing&status=revoked');
    expect(both.records.every((r) => r.type === 'data_processing' && r.status === 'revoked')).toBe(true);
    expect(both.total).toBe(both.records.length);
  });

  itDb('AC-S10B-26 answers at most 200 rows and states the full total', async () => {
    for (let i = 0; i < 70; i++) await testing.createApplicationInStatus(ctx.ds, { status: 'Auto-approved', applicantId: await newApplicant(ctx) });
    const all = await records();
    expect(all.records.length).toBeLessThanOrEqual(200);
    expect(all.total).toBeGreaterThanOrEqual(210);
    expect(all.records).toHaveLength(200);
  }, 180_000);

  itDb('AC-S10B-27 only Compliance can read the records; others get 403, no token 401; Compliance cannot grant, revoke or write', async () => {
    for (const u of ['paolo', 'rina', 'marco', 'ella', 'demo'] as const) {
      const res = await list('', u);
      expect([u, res.status]).toEqual([u, 403]);
    }
    expect((await call(ctx, 'get', '/consent-records')).status).toBe(401);
    expect((await list('', 'diane')).status).toBe(200);
    const app = await created(ctx, await newApplicant(ctx));
    expect((await grant(ctx, app.id, 'marketing', 'diane')).status).toBe(403);
    expect((await revoke(ctx, app.id, 'data_processing', REASON, 'diane')).status).toBe(403);
    for (const m of ['post', 'put', 'patch', 'delete'] as const) {
      const res = await call(ctx, m, '/consent-records', ctx.tokens.diane, {});
      expect([m, [404, 405].includes(res.status)]).toEqual([m, true]);
    }
  });

  itDb('AC-S10B-28 an unknown status or type filter is 422 with a field error; an empty result is an empty list', async () => {
    const badStatus = await list('?status=bogus');
    expect(badStatus.status).toBe(422);
    expect(fieldsOf(badStatus.body)).toContain('status');
    expect((badStatus.body as { records?: unknown }).records).toBeUndefined();
    const notGiven = await list('?status=not_given');
    expect(notGiven.status).toBe(422);
    const badType = await list('?type=bogus');
    expect(badType.status).toBe(422);
    expect(fieldsOf(badType.body)).toContain('type');
    const empty = await list('?type=data_sharing&status=revoked');
    expect(empty.status).toBe(200);
    expect(empty.body).toMatchObject({ records: [], total: 0 });
  });
});
