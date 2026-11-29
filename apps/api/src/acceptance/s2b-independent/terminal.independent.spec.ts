/**
 * S2b independent acceptance: a terminal case blocks everything, leaves the queues, frees the duplicate check.
 * Covers: AC-S2B-09 to AC-S2B-12 (12 is Should, included).
 */
import {
  NO_LOAN, RATIONALE, REASON, S3Ctx, applicationBody, boot2b, call, cancel, caseDto, createApplication, escalated, fixture, historyCount, historyOf,
  idsIn, itDb, lapsed, loanRecords, newApplicant, readCase, recBody, rowsOf, setOfferExpiry, shutdown, statusOf, terminalCase, withdraw,
} from './s2b-independent-support';

describe('S2b independent acceptance: terminal statuses', () => {
  let ctx: S3Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot2b();
  });
  afterAll(() => shutdown(ctx));

  const actions = (id: string): [string, () => ReturnType<typeof call>][] => [
    ['recommend', () => call(ctx, 'post', `/applications/${id}/recommendation`, ctx.tokens.paolo, recBody())],
    ['approve', () => call(ctx, 'post', `/applications/${id}/approval`, ctx.tokens.rina, {})],
    ['decline', () => call(ctx, 'post', `/applications/${id}/decline`, ctx.tokens.rina, { reasonCode: 'OV_OTHER', rationale: RATIONALE })],
    ['accept offer', () => call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens.paolo)],
    ['prepare booking', () => call(ctx, 'post', `/applications/${id}/booking`, ctx.tokens.marco)],
    ['approve booking', () => call(ctx, 'post', `/applications/${id}/booking/approve`, ctx.tokens.ella, undefined, { 'Idempotency-Key': `k-${id}` })],
    ['retry booking', () => call(ctx, 'post', `/applications/${id}/booking/retry`, ctx.tokens.marco)],
    ['withdraw', () => withdraw(ctx, id, { reason: REASON })],
    ['cancel', () => cancel(ctx, id, { reason: REASON })],
  ];

  itDb('AC-S2B-09 every action on a Withdrawn, Cancelled or Expired case is 409 and changes nothing', async () => {
    const cases: [string, string][] = [
      ['Withdrawn', await terminalCase(ctx, 'Withdrawn', 'Recommended')],
      ['Cancelled', await terminalCase(ctx, 'Cancelled', 'Offer accepted')],
      ['Expired', await terminalCase(ctx, 'Expired')],
    ];
    for (const [status, id] of cases) {
      const before = { status: await statusOf(ctx, id), history: await historyCount(ctx, id), loan: await loanRecords(ctx, id) };
      expect(before.status).toBe(status);
      for (const [name, run] of actions(id)) {
        const res = await run();
        expect([status, name, res.status]).toEqual([status, name, 409]);
      }
      expect({ status: await statusOf(ctx, id), history: await historyCount(ctx, id), loan: await loanRecords(ctx, id) }).toEqual(before);
      expect(before.loan).toEqual(NO_LOAN);
    }
  });

  itDb('AC-S2B-09 a closure in the middle of booking stops the booking: the supervisor gets 409 and no loan exists', async () => {
    const id = await fixture(ctx, 'Pending booking approval');
    expect((await cancel(ctx, id)).status).toBe(200);
    const res = await call(ctx, 'post', `/applications/${id}/booking/approve`, ctx.tokens.ella, undefined, { 'Idempotency-Key': `k-mid-${id}` });
    expect(res.status).toBe(409);
    expect(await statusOf(ctx, id)).toBe('Cancelled');
    expect(await loanRecords(ctx, id)).toEqual(NO_LOAN);
  });

  itDb('AC-S2B-09 a wrong role on a terminal case is still refused as before (403 for the approver booking, 401 without token)', async () => {
    const id = await terminalCase(ctx, 'Withdrawn');
    expect((await call(ctx, 'post', `/applications/${id}/booking`, ctx.tokens.rina)).status).toBe(403);
    expect((await call(ctx, 'post', `/applications/${id}/accept-offer`)).status).toBe(401);
  });

  itDb('AC-S2B-10 closed cases are in no queue and not in the loan ops list; the loan officer still lists them', async () => {
    const referred = await fixture(ctx, 'Referred');
    const recommended = await fixture(ctx, 'Recommended');
    const accepted = await fixture(ctx, 'Offer accepted');
    const expiredId = await terminalCase(ctx, 'Expired');
    // before: each is where it belongs
    expect(idsIn((await call(ctx, 'get', '/queues/referral', ctx.tokens.paolo)).body)).toContain(referred);
    expect(idsIn((await call(ctx, 'get', '/queues/approval', ctx.tokens.rina)).body)).toContain(recommended);
    expect(idsIn((await call(ctx, 'get', '/applications', ctx.tokens.marco)).body)).toContain(accepted);

    for (const id of [referred, recommended, accepted]) expect((await withdraw(ctx, id)).status).toBe(200);
    const closed = [referred, recommended, accepted, expiredId];

    const lists: [string, string, 'paolo' | 'rina' | 'marco' | 'ella'][] = [
      ['referral queue', '/queues/referral', 'paolo'],
      ['approval queue', '/queues/approval', 'rina'],
      ['booking failed queue (loan ops)', '/queues/booking-failed', 'marco'],
      ['booking failed queue (supervisor)', '/queues/booking-failed', 'ella'],
      ['loan ops list', '/applications', 'marco'],
      ['supervisor list', '/applications', 'ella'],
    ];
    for (const [label, path, user] of lists) {
      const res = await call(ctx, 'get', path, ctx.tokens[user]);
      expect([label, res.status]).toEqual([label, 200]);
      const ids = idsIn(res.body);
      for (const id of closed) expect([label, ids.includes(id)]).toEqual([label, false]);
    }
    // loan ops cannot open the closed accepted case
    expect((await readCase(ctx, accepted, 'marco')).status).toBe(403);

    // the loan officer finds all of them in the case list, as closed
    const rows = rowsOf((await call(ctx, 'get', '/applications', ctx.tokens.paolo)).body);
    const statusById = new Map(rows.map((r) => [(r.id ?? r.applicationId) as string, r.status]));
    expect(statusById.get(referred)).toBe('Withdrawn');
    expect(statusById.get(recommended)).toBe('Withdrawn');
    expect(statusById.get(accepted)).toBe('Withdrawn');
    expect(statusById.get(expiredId)).toBe('Expired');
  });

  itDb('AC-S2B-10 the queues stay closed to the wrong role and to anonymous callers', async () => {
    expect((await call(ctx, 'get', '/queues/approval', ctx.tokens.marco)).status).toBe(403);
    expect((await call(ctx, 'get', '/queues/referral', ctx.tokens.rina)).status).toBe(403);
    expect((await call(ctx, 'get', '/queues/booking-failed', ctx.tokens.paolo)).status).toBe(403);
    for (const path of ['/queues/referral', '/queues/approval', '/queues/booking-failed', '/applications']) {
      expect([path, (await call(ctx, 'get', path)).status]).toEqual([path, 401]);
    }
  });

  itDb('AC-S2B-11 a new application for the same applicant and product is accepted after Withdrawn, Cancelled and Expired', async () => {
    // control: an open Referred case blocks
    const control = await newApplicant(ctx);
    const open = await fixture(ctx, 'Referred', { applicantId: control });
    expect((await createApplication(ctx, control)).status).toBe(409);

    // Withdrawn
    expect((await withdraw(ctx, open)).status).toBe(200);
    expect((await createApplication(ctx, control)).status).toBe(201);

    // Cancelled
    const a2 = await newApplicant(ctx);
    const approved = await fixture(ctx, 'Approved', { applicantId: a2 });
    expect((await createApplication(ctx, a2)).status).toBe(409);
    expect((await cancel(ctx, approved)).status).toBe(200);
    expect((await createApplication(ctx, a2)).status).toBe(201);

    // Expired: the lapsed offer has not been read yet, so the create itself must apply the expiry
    const a3 = await newApplicant(ctx);
    const lapsedId = await fixture(ctx, 'Auto-approved', { applicantId: a3 });
    await setOfferExpiry(ctx, lapsedId, lapsed());
    const res = await createApplication(ctx, a3);
    expect(res.status).toBe(201);
    expect(await statusOf(ctx, lapsedId)).toBe('Expired');
  });

  itDb('AC-S2B-11 an Escalated case still blocks a new application', async () => {
    const applicant = await newApplicant(ctx);
    await fixture(ctx, 'Escalated', { applicantId: applicant });
    const res = await call(ctx, 'post', '/applications', ctx.tokens.paolo, applicationBody(applicant));
    expect(res.status).toBe(409);
  });

  itDb('AC-S2B-12 a Withdrawn case stays readable with decision, recommendation, history and closure reason', async () => {
    const id = await fixture(ctx, 'Recommended');
    expect((await withdraw(ctx, id, { reason: 'Borrower found another lender' })).status).toBe(200);
    const dto = await caseDto(ctx, id);
    expect(dto.status).toBe('Withdrawn');
    expect(dto.recommendation).not.toBeNull();
    expect(dto.closure).toMatchObject({ kind: 'Withdrawn', reason: 'Borrower found another lender' });
    const decision = await call(ctx, 'get', `/applications/${id}/decision`, ctx.tokens.paolo);
    expect(decision.status).toBe(200);
    expect(decision.body.applicationId).toBe(id);
    const h = await historyOf(ctx, id);
    expect(h.some((e) => e.action === 'Withdrawn' && e.toStatus === 'Withdrawn')).toBe(true);
    expect(h.length).toBeGreaterThan(1);
  });

  itDb('AC-S2B-12 an Expired case stays readable by the loan officer', async () => {
    const id = await terminalCase(ctx, 'Expired');
    const dto = await caseDto(ctx, id);
    expect(dto.status).toBe('Expired');
    expect(dto.closure).toMatchObject({ kind: 'Expired', byName: null });
    expect((await call(ctx, 'get', `/applications/${id}/decision`, ctx.tokens.paolo)).status).toBe(200);
    expect((await historyOf(ctx, id)).some((e) => e.action === 'Offer expired')).toBe(true);
  });

  itDb('AC-S2B-12 a closed case is not readable by loan ops; an escalated case keeps the Compliance rules of AC-S3-19', async () => {
    const id = await terminalCase(ctx, 'Withdrawn', 'Referred');
    expect((await readCase(ctx, id, 'marco')).status).toBe(403);
    expect((await call(ctx, 'get', `/applications/${id}`)).status).toBe(401);

    const esc = await escalated(ctx);
    const forOfficer = await readCase(ctx, esc);
    expect(forOfficer.body).toMatchObject({ status: 'Declined', readOnly: true });
    expect((await call(ctx, 'get', `/applications/${esc}/compliance`, ctx.tokens.diane)).status).toBe(200);
    expect((await call(ctx, 'get', `/applications/${esc}/compliance`, ctx.tokens.paolo)).status).toBe(403);
  });
});
