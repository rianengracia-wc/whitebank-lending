import { SEED_IDS, testing } from '@whitebank/base';
import { PROBLEM, boot, call, countRows, itDb, newApplicant, shutdown, statusOf, type Ctx } from '../acceptance/support';

type Rec = NonNullable<Parameters<typeof testing.createApplicationInStatus>[1]>['recommendation'];

describe('approvals, escalation and decline over HTTP (task 4.2, 4.3)', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  const recommended = async (recommendation?: Rec, ruleSetId?: string) =>
    testing.createApplicationInStatus(ctx.ds, { status: 'Recommended', applicantId: await newApplicant(ctx), recommendation, ruleSetId });
  const approve = (id: string, who: 'paolo' | 'rina' | 'marco' | 'ella' = 'rina') => call(ctx, 'post', `/applications/${id}/approval`, ctx.tokens[who]);
  const decline = (id: string, body: unknown, who: 'paolo' | 'rina' = 'rina') => call(ctx, 'post', `/applications/${id}/decline`, ctx.tokens[who], body);
  const history = async (id: string) => (await call(ctx, 'get', `/applications/${id}/history`, ctx.tokens.paolo)).body as { action: string; note: Record<string, string>; actorName: string; toStatus: string }[];

  itDb('AC-F2-12 approving a counter-offer sets the offer, the status and an approval row that references the unchanged decision record', async () => {
    const id = await recommended();
    const [before] = await ctx.ds.query(`SELECT * FROM decision_records WHERE application_id = $1`, [id]);
    const res = await approve(id);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'Approved', amount: '150000.00', tenorMonths: 24, offer: { amount: '120000.00', tenorMonths: 36 }, approval: { outcome: 'approved', amount: '120000.00', limit: '1000000.00', approverName: 'Rina Aquino' } });
    const [row] = await ctx.ds.query(`SELECT decision_record_id, outcome FROM approvals WHERE application_id = $1`, [id]);
    expect(row).toEqual({ decision_record_id: before.id, outcome: 'approved' });
    expect((await ctx.ds.query(`SELECT * FROM decision_records WHERE application_id = $1`, [id]))[0]).toEqual(before);
    const h = (await history(id)).pop()!;
    expect(h).toMatchObject({ action: 'approve', toStatus: 'Approved', actorName: 'Rina Aquino' });
    expect(h.note).toMatchObject({ amount: '120000.00', limit: '1000000.00' });
  });

  itDb('AC-F2-12 an approve recommendation is approved at the requested terms; a decline recommendation cannot be approved', async () => {
    const a = await recommended({ decision: 'approve' });
    const res = await approve(a);
    expect(res.body.offer).toMatchObject({ amount: '150000.00', tenorMonths: 24 });
    const d = await recommended({ decision: 'decline' });
    expect((await approve(d)).status).toBe(409);
    expect(await statusOf(ctx, d)).toBe('Recommended');
  });

  for (const [amount, outcome] of [['999999.99', 200], ['1000000.00', 200], ['1000000.01', 403]] as const) {
    itDb(`AC-F2-13 ${amount} against the limit of 1000000.00 answers ${outcome}`, async () => {
      const id = await recommended({ amount });
      const res = await approve(id);
      expect(res.status).toBe(outcome);
      if (outcome === 200) {
        expect(await statusOf(ctx, id)).toBe('Approved');
        return;
      }
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(res.body.detail).toContain('PHP 1,000,000.00');
      expect(res.body.detail).toContain('PHP 1,000,000.01');
      expect(await statusOf(ctx, id)).toBe('Escalated');
      const [row] = await ctx.ds.query(`SELECT outcome, amount, limit_amount FROM approvals WHERE application_id = $1`, [id]);
      expect(row).toEqual({ outcome: 'escalated', amount: '1000000.01', limit_amount: '1000000.00' });
      const h = (await history(id)).pop()!;
      expect(h).toMatchObject({ action: 'escalate', toStatus: 'Escalated', actorName: 'Rina Aquino' });
      expect(h.note).toMatchObject({ amount: '1000000.01', limit: '1000000.00' });
      expect((await approve(id)).status).toBe(409);
      expect(await countRows(ctx, 'approvals', id)).toBe(1);
    });
  }

  itDb('AC-F2-15 a case without a recommendation is 409 and the approver cannot approve her own recommendation (403)', async () => {
    const referred = await testing.createApplicationInStatus(ctx.ds, { status: 'Referred', applicantId: await newApplicant(ctx), ruleSetId: SEED_IDS.ruleSetV2 });
    expect((await approve(referred)).status).toBe(409);
    expect(await statusOf(ctx, referred)).toBe('Referred');
    const own = await recommended({ authorId: SEED_IDS.rina });
    const res = await approve(own);
    expect(res.status).toBe(403);
    expect((await decline(own, { reasonCode: 'OV_OTHER', rationale: 'Declining my own recommendation.' })).status).toBe(403);
    expect(await statusOf(ctx, own)).toBe('Recommended');
    expect(await countRows(ctx, 'approvals', own)).toBe(0);
  });

  itDb('AC-F2-16 the officer, loan ops and the supervisor cannot approve or decline and nothing changes', async () => {
    const id = await recommended();
    for (const who of ['paolo', 'marco', 'ella'] as const) {
      expect((await approve(id, who)).status).toBe(403);
      expect((await call(ctx, 'post', `/applications/${id}/decline`, ctx.tokens[who], { reasonCode: 'OV_OTHER', rationale: 'Not allowed to decline.' })).status).toBe(403);
    }
    expect(await statusOf(ctx, id)).toBe('Recommended');
    expect(await countRows(ctx, 'approvals', id)).toBe(0);
  });

  itDb('AC-F2-17 declining with a reason code and rationale declines the case with borrower-safe text', async () => {
    const id = await recommended();
    const res = await decline(id, { reasonCode: 'OV_POLICY_EXCEPTION', rationale: 'Outside the policy exception we can grant.' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'Declined', approval: { outcome: 'declined', reasonCode: 'OV_POLICY_EXCEPTION' } });
    // The application carries the borrower-safe wording too, so a screen can show it without reading the history.
    expect(res.body.approval.borrowerText).toEqual(expect.any(String));
    expect(res.body.approval.borrowerText).not.toMatch(/OV_|rationale|policy exception/i);
    const h = (await history(id)).pop()!;
    expect(h).toMatchObject({ action: 'decline', toStatus: 'Declined', actorName: 'Rina Aquino' });
    expect(h.note.borrowerText).toEqual(expect.any(String));
    expect(h.note.borrowerText).not.toMatch(/OV_|thin file|rationale/i);
    expect((await approve(id)).status).toBe(409);
  });

  itDb('AC-F2-17 a decline without a reason code or rationale, or with an unknown code, is 422 and the case stays Recommended', async () => {
    const id = await recommended();
    for (const [body, field] of [
      [{ rationale: 'A good enough rationale.' }, 'reasonCode'],
      [{ reasonCode: 'OV_OTHER' }, 'rationale'],
      [{ reasonCode: 'OV_NOPE', rationale: 'A good enough rationale.' }, 'reasonCode'],
    ] as const) {
      const res = await decline(id, body);
      expect(res.status).toBe(422);
      expect(res.body.errors.map((e: { field: string }) => e.field)).toContain(field);
    }
    expect(await statusOf(ctx, id)).toBe('Recommended');
    expect(await countRows(ctx, 'approvals', id)).toBe(0);
  });

  itDb('AC-F2-21 the approver sees history only for cases with a recommendation; the trail shows every step in order', async () => {
    const referred = await testing.createApplicationInStatus(ctx.ds, { status: 'Referred', applicantId: await newApplicant(ctx), ruleSetId: SEED_IDS.ruleSetV2 });
    expect((await call(ctx, 'get', `/applications/${referred}/history`, ctx.tokens.rina)).status).toBe(403);
    const id = await recommended({ amount: '1000000.01' });
    expect((await call(ctx, 'get', `/applications/${id}/history`, ctx.tokens.rina)).status).toBe(200);
    await approve(id);
    expect((await history(id)).map((h) => h.action).slice(-2)).toEqual(['fixture', 'escalate']);
  });

  itDb('AC-F2-14 a lower limit in a newer rule-set version applies to a new application only; the pinned one keeps its limit', async () => {
    const pinned = await recommended({ amount: '300000.00' }); // pinned to v2 (limit 1,000,000.00)
    await testing.createRuleSetVersion(ctx.ds, 'v3', { [SEED_IDS.rina]: '100000.00' });
    const fresh = await recommended({ amount: '300000.00' }, (await ctx.ds.query(`SELECT id FROM ruleset_versions WHERE version = 'v3'`))[0].id);
    expect((await approve(fresh)).status).toBe(403);
    expect(await statusOf(ctx, fresh)).toBe('Escalated');
    const res = await approve(pinned);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('Approved');
  });
});
