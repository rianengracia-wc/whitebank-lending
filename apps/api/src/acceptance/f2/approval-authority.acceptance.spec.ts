import { SEED_IDS, testing } from '@whitebank/base';
import type { ApplicationDto, DecisionDto, HistoryEntryDto } from '@whitebank/core';
import {
  Ctx, PROBLEM, RATIONALE, approveCase, boot, call, countRows, declineCase, fixture, historyCount, itDb, joelReferred, recBody, recommend,
  recommendedAt, shutdown, statusOf,
} from './f2-support';
import { signIn } from '../../test-utils';

describe('F2 acceptance: approval and authority', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  // The AC-F2-14 tests add a newer rule set with another limit, and a new application pins the newest one. After every test a
  // version with Rina's normal limit becomes the newest again, so a later test never inherits an earlier test's limit.
  let restores = 0;
  afterEach(async () => {
    if (ctx) await testing.createRuleSetVersion(ctx.ds, `v9-restore-${++restores}`, { [SEED_IDS.rina]: '1000000.00' });
  });

  const readApp = async (id: string, user: 'paolo' | 'rina' = 'paolo') => (await call(ctx, 'get', `/applications/${id}`, ctx.tokens[user])).body as ApplicationDto;
  const historyOf = async (id: string) => (await call(ctx, 'get', `/applications/${id}/history`, ctx.tokens.paolo)).body as HistoryEntryDto[];
  // Carlos is signed in on demand: the shared token map holds the four F1 users only.
  const approveAsCarlos = async (id: string) => call(ctx, 'post', `/applications/${id}/approval`, await signIn(ctx.app, 'carlos'), {});
  const nApprovals = (id: string) => countRows(ctx, 'approvals', id);

  itDb('AC-F2-12 Rina approves Joel counter-offer: Approved, offer 120000.00 over 36, request still 200000.00', async () => {
    const app = await joelReferred(ctx);
    expect([200, 201]).toContain((await recommend(ctx, app.id, recBody())).status);
    const before = await historyCount(ctx, app.id);
    const res = await approveCase(ctx, app.id);
    expect([200, 201]).toContain(res.status);
    expect(await statusOf(ctx, app.id)).toBe('Approved');
    const read = await readApp(app.id);
    expect(read.offer).toMatchObject({ amount: '120000.00', tenorMonths: 36, annualRate: expect.stringMatching(/^0?\.?12|12/) });
    expect([read.amount, read.tenorMonths]).toEqual(['200000.00', 36]);
    expect(read.approval).toMatchObject({ outcome: 'approved', approverName: 'Rina Aquino', limit: '1000000.00', amount: '120000.00' });
    const h = await historyOf(app.id);
    expect(h).toHaveLength(before + 1);
    expect(h.at(-1)).toMatchObject({ fromStatus: 'Recommended', toStatus: 'Approved', actorName: 'Rina Aquino' });
  });

  itDb('AC-F2-12 approving a recommendation to approve keeps the requested terms as the offer', async () => {
    const app = await joelReferred(ctx);
    await recommend(ctx, app.id, { decision: 'approve', reasonCode: 'OV_RELATIONSHIP', rationale: RATIONALE });
    expect([200, 201]).toContain((await approveCase(ctx, app.id)).status);
    expect((await readApp(app.id)).offer).toMatchObject({ amount: '200000.00', tenorMonths: 36 });
  });

  itDb('AC-F2-12 the approval references the decision record and leaves it unchanged', async () => {
    const app = await joelReferred(ctx);
    const d = (await call(ctx, 'get', `/applications/${app.id}/decision`, ctx.tokens.paolo)).body as DecisionDto;
    const before = (await ctx.ds.query(`SELECT * FROM decision_records WHERE application_id = $1`, [app.id]))[0];
    await recommend(ctx, app.id, recBody());
    await approveCase(ctx, app.id);
    expect((await readApp(app.id)).approval?.decisionRecordId).toBe(d.id);
    expect((await ctx.ds.query(`SELECT * FROM decision_records WHERE application_id = $1`, [app.id]))[0]).toEqual(before);
  });

  itDb('AC-F2-12 the approver sees her own limit on the case; the officer does not', async () => {
    const id = await recommendedAt(ctx, '120000.00');
    expect((await readApp(id, 'rina')).authorityLimit).toBe('1000000.00');
    expect((await readApp(id, 'paolo')).authorityLimit).toBeNull();
  });

  itDb('AC-F2-13 / AC-F2-14 boundary: 999999.99 and 1000000.00 are Approved', async () => {
    for (const amount of ['999999.99', '1000000.00']) {
      const id = await recommendedAt(ctx, amount);
      expect([200, 201]).toContain((await approveCase(ctx, id)).status);
      expect(await statusOf(ctx, id)).toBe('Approved');
    }
  });

  itDb('AC-F2-13 / AC-F2-14 boundary: 1000000.01 is 403 naming the limit, status Escalated, history entry, second approval 409', async () => {
    const id = await recommendedAt(ctx, '1000000.01');
    const before = await historyCount(ctx, id);
    const res = await approveCase(ctx, id);
    expect(res.status).toBe(403);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(res.body.detail).toMatch(/1[, ]?000[, ]?000\.00/);
    expect(res.body.detail).toMatch(/limit/i);
    expect(await statusOf(ctx, id)).toBe('Escalated');
    const h = await historyOf(id);
    expect(h).toHaveLength(before + 1);
    expect(h.at(-1)).toMatchObject({ fromStatus: 'Recommended', toStatus: 'Escalated', actorName: 'Rina Aquino' });
    expect(JSON.stringify(h.at(-1))).toContain('1000000.01');
    expect(JSON.stringify(h.at(-1))).toContain('1000000.00');
    expect(await ctx.ds.query(`SELECT outcome, amount::text, limit_amount::text FROM approvals WHERE application_id = $1`, [id])).toEqual([
      { outcome: 'escalated', amount: '1000000.01', limit_amount: '1000000.00' },
    ]);
    const again = await approveCase(ctx, id);
    expect(again.status).toBe(409);
    expect(await statusOf(ctx, id)).toBe('Escalated');
    expect(await historyCount(ctx, id)).toBe(before + 1);
    expect(await nApprovals(id)).toBe(1);
  });

  itDb('AC-S3B-01 a PHP 150,000 case is escalated for Carlos (limit 100,000) and approved by Rina', async () => {
    const id = await recommendedAt(ctx, '150000.00');
    const before = await historyCount(ctx, id);
    const res = await approveAsCarlos(id);
    expect(res.status).toBe(403);
    expect(res.body.detail).toMatch(/100[, ]?000\.00/);
    expect(await statusOf(ctx, id)).toBe('Escalated');
    const last = (await historyOf(id)).at(-1);
    expect(last).toMatchObject({ toStatus: 'Escalated', actorName: 'Carlos Mendoza' });
    expect(JSON.stringify(last)).toContain('150000.00');
    expect(JSON.stringify(last)).toContain('100000.00');
    expect(await historyCount(ctx, id)).toBe(before + 1);
    expect(await ctx.ds.query(`SELECT outcome, limit_amount::text FROM approvals WHERE application_id = $1`, [id])).toEqual([{ outcome: 'escalated', limit_amount: '100000.00' }]);
    const other = await recommendedAt(ctx, '150000.00');
    expect([200, 201]).toContain((await approveCase(ctx, other, 'rina')).status);
    expect(await statusOf(ctx, other)).toBe('Approved');
  });

  itDb('AC-S3B-02 Carlos is approved at exactly 100,000.00 and escalated at 100,000.01', async () => {
    const at = await recommendedAt(ctx, '100000.00');
    const over = await recommendedAt(ctx, '100000.01');
    expect([200, 201]).toContain((await approveAsCarlos(at)).status);
    expect(await statusOf(ctx, at)).toBe('Approved');
    expect((await approveAsCarlos(over)).status).toBe(403);
    expect(await statusOf(ctx, over)).toBe('Escalated');
  });

  itDb('AC-F2-13 an approval of an unknown application is 404; without a token 401', async () => {
    expect((await approveCase(ctx, '00000000-0000-4000-8000-000000000000')).status).toBe(404);
    expect((await call(ctx, 'post', `/applications/${await recommendedAt(ctx, '120000.00')}/approval`, undefined, {})).status).toBe(401);
  });

  itDb('AC-F2-14 the limit follows the rule set pinned to the application', async () => {
    const low = await testing.createRuleSetVersion(ctx.ds, 'v3-low', { [SEED_IDS.rina]: '100000.00' });
    const pinnedLow = await recommendedAt(ctx, '120000.00', { ruleSetId: low });
    const pinnedV2 = await recommendedAt(ctx, '120000.00');
    expect((await approveCase(ctx, pinnedLow)).status).toBe(403);
    expect(await statusOf(ctx, pinnedLow)).toBe('Escalated');
    expect([200, 201]).toContain((await approveCase(ctx, pinnedV2)).status);
    expect(await statusOf(ctx, pinnedV2)).toBe('Approved');
  });

  itDb('AC-F2-14 an approver with no entry in the pinned rule set cannot approve (403)', async () => {
    const none = await testing.createRuleSetVersion(ctx.ds, 'v3-none', {});
    const id = await recommendedAt(ctx, '120000.00', { ruleSetId: none });
    expect(await approveCase(ctx, id).then((r) => r.status)).toBe(403);
    expect(await statusOf(ctx, id)).not.toBe('Approved');
  });

  itDb('AC-F2-15 a case without a recommendation cannot be approved: 409, stays Referred, nothing stored', async () => {
    const app = await joelReferred(ctx);
    const before = await historyCount(ctx, app.id);
    const res = await approveCase(ctx, app.id);
    expect(res.status).toBe(409);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(await statusOf(ctx, app.id)).toBe('Referred');
    expect(await nApprovals(app.id)).toBe(0);
    expect(await historyCount(ctx, app.id)).toBe(before);
  });

  itDb('AC-F2-15 an approver cannot approve a recommendation she authored: 403, stays Recommended', async () => {
    const id = await recommendedAt(ctx, '120000.00', { recommendation: { decision: 'counter_offer', amount: '120000.00', tenorMonths: 36, authorId: SEED_IDS.rina } });
    const before = await historyCount(ctx, id);
    const res = await approveCase(ctx, id);
    expect(res.status).toBe(403);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(await statusOf(ctx, id)).toBe('Recommended');
    expect(await nApprovals(id)).toBe(0);
    expect(await historyCount(ctx, id)).toBe(before);
    // A different author's recommendation is approved by her (control).
    const other = await recommendedAt(ctx, '120000.00');
    expect([200, 201]).toContain((await approveCase(ctx, other)).status);
  });

  itDb('AC-F2-16 officer (even the recommender), loan ops and supervisor get 403 approving; anonymous 401; stays Recommended', async () => {
    const id = await recommendedAt(ctx, '120000.00');
    for (const u of ['paolo', 'marco', 'ella'] as const) {
      const res = await approveCase(ctx, id, u);
      expect(res.status).toBe(403);
      expect(res.headers['content-type']).toMatch(PROBLEM);
    }
    expect((await call(ctx, 'post', `/applications/${id}/approval`, undefined, {})).status).toBe(401);
    expect(await statusOf(ctx, id)).toBe('Recommended');
    expect(await nApprovals(id)).toBe(0);
  });

  itDb('AC-F2-16 the other roles cannot decline either (403)', async () => {
    const id = await recommendedAt(ctx, '120000.00');
    for (const u of ['paolo', 'marco', 'ella'] as const) {
      expect((await declineCase(ctx, id, { reasonCode: 'OV_OTHER', rationale: RATIONALE }, u)).status).toBe(403);
    }
    expect(await statusOf(ctx, id)).toBe('Recommended');
  });

  itDb('AC-F2-18 acceptance is refused with 409 before approval (Referred, Recommended, Escalated, Declined)', async () => {
    for (const status of ['Referred', 'Recommended', 'Escalated', 'Declined'] as const) {
      const id = await fixture(ctx, status);
      const res = await call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens.paolo);
      expect(res.status).toBe(409);
      expect(await statusOf(ctx, id)).toBe(status);
    }
  });

  itDb('AC-F2-18 the counter-offer is accepted after approval: Offer accepted, Paolo, simulated', async () => {
    const app = await joelReferred(ctx);
    await recommend(ctx, app.id, recBody());
    await approveCase(ctx, app.id);
    const res = await call(ctx, 'post', `/applications/${app.id}/accept-offer`, ctx.tokens.paolo);
    expect([200, 201]).toContain(res.status);
    const read = await readApp(app.id);
    expect(read).toMatchObject({ status: 'Offer accepted', simulated: true, offerAcceptedBy: expect.any(String) });
    expect(read.offer).toMatchObject({ amount: '120000.00', tenorMonths: 36 });
    expect(await ctx.ds.query(`SELECT offer_accepted_by FROM applications WHERE id = $1`, [app.id])).toEqual([{ offer_accepted_by: SEED_IDS.paolo }]);
  });

  itDb('AC-F2-18 only the officer accepts an approved offer (403 for the others, 401 anonymous)', async () => {
    const id = await fixture(ctx, 'Approved');
    for (const u of ['rina', 'marco', 'ella'] as const) expect((await call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens[u])).status).toBe(403);
    expect((await call(ctx, 'post', `/applications/${id}/accept-offer`)).status).toBe(401);
    expect(await statusOf(ctx, id)).toBe('Approved');
  });
});
