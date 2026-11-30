import { Ctx, S2bCtx, boot2b, call, cancel, createApplication, fixture, freshApplicant, historyOf, itDb, recBody, rowCount, setExpiry, statusNow, withdraw } from './s2b-support';

const ACTIONS: { name: string; user: 'paolo' | 'rina' | 'marco' | 'ella'; run: (ctx: Ctx, id: string) => Promise<{ status: number }> }[] = [
  { name: 'recommend', user: 'paolo', run: (c, id) => call(c, 'post', `/applications/${id}/recommendation`, c.tokens.paolo, recBody()) },
  { name: 'approve', user: 'rina', run: (c, id) => call(c, 'post', `/applications/${id}/approval`, c.tokens.rina, {}) },
  { name: 'decline', user: 'rina', run: (c, id) => call(c, 'post', `/applications/${id}/decline`, c.tokens.rina, { reasonCode: 'OV_OTHER', rationale: 'Income cannot be verified' }) },
  { name: 'accept offer', user: 'paolo', run: (c, id) => call(c, 'post', `/applications/${id}/accept-offer`, c.tokens.paolo) },
  { name: 'prepare booking', user: 'marco', run: (c, id) => call(c, 'post', `/applications/${id}/booking`, c.tokens.marco) },
  { name: 'approve booking', user: 'ella', run: (c, id) => call(c, 'post', `/applications/${id}/booking/approve`, c.tokens.ella, undefined, { 'Idempotency-Key': `k-${id}` }) },
  { name: 'retry booking', user: 'marco', run: (c, id) => call(c, 'post', `/applications/${id}/booking/retry`, c.tokens.marco, undefined, { 'Idempotency-Key': `k-${id}` }) },
  { name: 'withdraw', user: 'paolo', run: (c, id) => withdraw(c, id) },
  { name: 'cancel', user: 'paolo', run: (c, id) => cancel(c, id) },
];

describe('S2b terminal statuses (AC-S2B-09 to 11)', () => {
  let ctx: S2bCtx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot2b();
  });
  afterAll(async () => {
    await ctx?.app?.close();
    if (ctx?.ds?.isInitialized) await ctx.ds.destroy();
  });

  /** One closed case per terminal status, reached the way a user would reach it. */
  async function terminalCases(): Promise<Record<string, string>> {
    const withdrawn = await fixture(ctx, 'Recommended');
    await withdraw(ctx, withdrawn);
    const cancelled = await fixture(ctx, 'Pending booking approval');
    await cancel(ctx, cancelled);
    const expired = await fixture(ctx, 'Auto-approved');
    await setExpiry(ctx, expired, new Date(Date.now() - 1000));
    expect(await statusNow(ctx, expired)).toBe('Expired');
    return { Withdrawn: withdrawn, Cancelled: cancelled, Expired: expired };
  }

  const loanRows = async (id: string) => (await rowCount(ctx, 'sim_loan_accounts', id)) + (await rowCount(ctx, 'sim_disbursements', id));

  itDb('AC-S2B-09 every action answers 409 on a Withdrawn, Cancelled or Expired case and changes nothing', async () => {
    for (const [status, id] of Object.entries(await terminalCases())) {
      const before = (await historyOf(ctx, id)).length;
      for (const a of ACTIONS) {
        expect({ status, action: a.name, answer: (await a.run(ctx, id)).status }).toEqual({ status, action: a.name, answer: 409 });
      }
      expect(await statusNow(ctx, id)).toBe(status);
      expect((await historyOf(ctx, id)).length).toBe(before);
      expect(await loanRows(id)).toBe(0);
    }
  });

  itDb('AC-S2B-09 cancelling in the middle of booking stops the booking', async () => {
    const id = await fixture(ctx, 'Pending booking approval');
    expect((await cancel(ctx, id)).status).toBe(200);
    const res = await call(ctx, 'post', `/applications/${id}/booking/approve`, ctx.tokens.ella, undefined, { 'Idempotency-Key': 'k-after-cancel' });
    expect(res.status).toBe(409);
    expect(await statusNow(ctx, id)).toBe('Cancelled');
    expect(await loanRows(id)).toBe(0);
  });

  itDb('AC-S2B-10 closed cases leave the queues and loan ops cannot open them', async () => {
    const referred = await fixture(ctx, 'Referred');
    const recommended = await fixture(ctx, 'Recommended');
    const accepted = await fixture(ctx, 'Offer accepted');
    const ids = [referred, recommended, accepted];
    const ofQueue = async (path: string, user: 'paolo' | 'rina' | 'marco') =>
      ((await call(ctx, 'get', path, ctx.tokens[user])).body as { applicationId?: string; id?: string }[]).map((r) => r.applicationId ?? r.id);
    const inLoanOps = async () => ((await call(ctx, 'get', '/applications', ctx.tokens.marco)).body as { id: string }[]).map((a) => a.id);
    expect(await ofQueue('/queues/referral', 'paolo')).toContain(referred);
    expect(await ofQueue('/queues/approval', 'rina')).toContain(recommended);
    expect(await inLoanOps()).toContain(accepted);
    for (const id of ids) expect((await withdraw(ctx, id)).status).toBe(200);
    expect(await ofQueue('/queues/referral', 'paolo')).not.toContain(referred);
    expect(await ofQueue('/queues/approval', 'rina')).not.toContain(recommended);
    expect(await inLoanOps()).not.toContain(accepted);
    expect((await call(ctx, 'get', `/applications/${accepted}`, ctx.tokens.marco)).status).toBe(403);
    expect(await ofQueue('/queues/booking-failed', 'marco')).not.toEqual(expect.arrayContaining(ids));
    const officerList = ((await call(ctx, 'get', '/applications', ctx.tokens.paolo)).body as { id: string }[]).map((a) => a.id);
    expect(officerList).toEqual(expect.arrayContaining(ids));
  });

  itDb('AC-S2B-11 a new application is allowed after a withdrawal, a cancellation or an expiry', async () => {
    for (const how of ['Withdrawn', 'Cancelled', 'Expired']) {
      const applicant = await freshApplicant(ctx);
      const first = (await createApplication(ctx, applicant)).body as { id: string; status: string };
      expect(first.status).toBe('Auto-approved');
      expect((await createApplication(ctx, applicant)).status).toBe(409);
      if (how === 'Withdrawn') await withdraw(ctx, first.id);
      if (how === 'Cancelled') await cancel(ctx, first.id);
      if (how === 'Expired') await setExpiry(ctx, first.id, new Date(Date.now() - 1000));
      const second = await createApplication(ctx, applicant);
      expect({ how, status: second.status }).toEqual({ how, status: 201 });
    }
  });

  itDb('AC-S2B-11 an Escalated case still blocks the duplicate check', async () => {
    const applicant = await freshApplicant(ctx);
    await fixture(ctx, 'Escalated', { applicantId: applicant });
    expect((await createApplication(ctx, applicant)).status).toBe(409);
  });
});
