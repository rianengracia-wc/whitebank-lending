import type { ConsentRecordsDto } from '@whitebank/core';
import { ALL_USERS, Ctx, REASON, boot, call, caseAt, consentsOf, f1Case, fieldsOf, fixture, grant, itDb, newApplicant, revoke, shutdown } from './s10b-support';

const list = (ctx: Ctx, query = '', user: 'diane' | 'paolo' | 'rina' | 'marco' | 'ella' | 'demo' = 'diane') =>
  call(ctx, 'get', `/consent-records${query}`, ctx.tokens[user]);
const records = (res: { body: unknown }) => res.body as ConsentRecordsDto;

describe('S10b acceptance: Compliance consent records', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  itDb('AC-S10B-26 lists the consents of every case with applicant, type, status, version, channel, latest change and reason', async () => {
    const a = await f1Case(ctx);
    const b = await caseAt(ctx, 'Offer accepted');
    const c = await caseAt(ctx, 'Auto-approved');
    await revoke(ctx, a, 'data_processing', { reason: 'withdrew at the branch' });
    await grant(ctx, c, 'marketing');
    const res = await list(ctx);
    expect(res.status).toBe(200);
    const mine = records(res).records.filter((r) => [a, b, c].includes(r.applicationId));
    expect(mine).toHaveLength(3 * 3 + 1);
    const revoked = mine.find((r) => r.applicationId === a && r.type === 'data_processing')!;
    expect(revoked).toMatchObject({ status: 'revoked', termsVersion: 'v3.2', channel: 'staff', changedBy: 'Paolo Tan', reason: 'withdrew at the branch' });
    expect(revoked.applicantName).toEqual(expect.any(String));
    const marketing = mine.find((r) => r.type === 'marketing')!;
    expect(marketing).toMatchObject({ applicationId: c, status: 'active', reason: null });
    // "not given" is not a record: no marketing or data sharing row exists for the other two cases.
    expect(mine.filter((r) => r.type === 'data_sharing')).toHaveLength(0);
    const times = records(res).records.map((r) => Date.parse(r.changedAt));
    expect(times).toEqual([...times].sort((x, y) => y - x));
    expect(records(res).total).toBeGreaterThanOrEqual(mine.length);
  });

  itDb('AC-S10B-26 filters by status and by type, and the total counts only the matches', async () => {
    const id = await caseAt(ctx, 'Auto-approved');
    await revoke(ctx, id, 'credit_check');
    await grant(ctx, id, 'data_sharing');
    const revoked = records(await list(ctx, '?status=revoked'));
    expect(revoked.records.length).toBeGreaterThan(0);
    expect(revoked.records.every((r) => r.status === 'revoked')).toBe(true);
    expect(revoked.total).toBe(revoked.records.length);
    expect(revoked.records.some((r) => r.applicationId === id && r.type === 'credit_check')).toBe(true);
    const sharing = records(await list(ctx, '?type=data_sharing'));
    expect(sharing.records.every((r) => r.type === 'data_sharing')).toBe(true);
    expect(sharing.records.some((r) => r.applicationId === id)).toBe(true);
    const both = records(await list(ctx, '?status=revoked&type=data_sharing'));
    expect(both.records.some((r) => r.applicationId === id)).toBe(false);
  });

  itDb('AC-S10B-28 an empty result is 200 with an empty list and a total of 0', async () => {
    const res = await list(ctx, '?status=revoked&type=terms');
    expect(res.status).toBe(200);
    expect(records(res)).toEqual({ records: [], total: 0 });
  });

  itDb('AC-S10B-28 an unknown status or type filter is 422 naming the field', async () => {
    const status = await list(ctx, '?status=gone');
    expect(status.status).toBe(422);
    expect(fieldsOf(status.body)).toEqual(['status']);
    const type = await list(ctx, '?type=cookies');
    expect(type.status).toBe(422);
    expect(fieldsOf(type.body)).toEqual(['type']);
    expect((await list(ctx, '?status=not_given')).status).toBe(422);
  });

  itDb('AC-S10B-27 only Compliance can read the list; no token is 401', async () => {
    for (const u of ALL_USERS.filter((x) => x !== 'diane')) expect((await list(ctx, '', u as 'paolo')).status).toBe(403);
    expect((await call(ctx, 'get', '/consent-records')).status).toBe(401);
  });

  itDb('AC-S10B-27 Compliance cannot change a consent, and opening an ordinary case or its consents stays 403', async () => {
    const id = await caseAt(ctx, 'Auto-approved');
    expect((await grant(ctx, id, 'marketing', 'diane')).status).toBe(403);
    expect((await revoke(ctx, id, 'credit_check', { reason: REASON }, 'diane')).status).toBe(403);
    expect((await consentsOf(ctx, id, 'diane')).status).toBe(403);
    expect((await call(ctx, 'get', `/applications/${id}`, ctx.tokens.diane)).status).toBe(403);
    // ...yet its consent is in the list.
    expect(records(await list(ctx)).records.some((r) => r.applicationId === id)).toBe(true);
    for (const method of ['post', 'put', 'patch', 'delete'] as const) {
      expect([404, 405]).toContain((await call(ctx, method, '/consent-records', ctx.tokens.diane, {})).status);
    }
  });

  itDb('AC-S10B-26 answers at most 200 rows and still states the full total', async () => {
    // 70 more cases of three consents each, so the list holds well over 200 records.
    for (let i = 0; i < 70; i++) await fixture(ctx, 'Auto-approved', { applicantId: await newApplicant(ctx) });
    const res = await list(ctx);
    expect(records(res).records).toHaveLength(200);
    expect(records(res).total).toBeGreaterThan(200);
  }, 120000);
});
