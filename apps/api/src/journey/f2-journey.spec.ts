import { SEED_IDS, buildSchedule, testing } from '@whitebank/base';
import type { ApplicationDto, HistoryEntryDto } from '@whitebank/core';
import { approve, boot, call, created, itDb, prepare, shutdown, statusOf, type Ctx } from '../acceptance/support';

const JOEL = { amount: '200000.00', tenorMonths: 36 };
const RECOMMENDATION = { decision: 'counter_offer', amount: '120000.00', tenorMonths: 36, reasonCode: 'OV_MITIGATING_FACTORS', rationale: 'Stable employment and a clean repayment record.' };

describe('F2 journeys: Joel across four roles (task 4.6)', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  itDb('AC-F2-21 Joel is referred, recommended, approved, accepted, prepared and booked on 120000.00 over 36 months', async () => {
    const joel = await created(ctx, SEED_IDS.joelApplicant, JOEL);
    expect(joel.status).toBe('Referred');
    const replayBefore = await call(ctx, 'post', `/applications/${joel.id}/decision/replay`, ctx.tokens.paolo);
    expect(replayBefore.body.matchesStored).toBe(true);

    expect((await call(ctx, 'post', `/applications/${joel.id}/recommendation`, ctx.tokens.paolo, RECOMMENDATION)).status).toBe(201);
    const approved = await call(ctx, 'post', `/applications/${joel.id}/approval`, ctx.tokens.rina);
    expect(approved.status).toBe(200);
    expect((approved.body as ApplicationDto).offer).toMatchObject({ amount: '120000.00', tenorMonths: 36 });
    expect((await call(ctx, 'post', `/applications/${joel.id}/accept-offer`, ctx.tokens.paolo)).status).toBe(200);
    expect((await prepare(ctx, joel.id)).status).toBe(201);
    const booked = await approve(ctx, joel.id, 'joel-journey-key');
    expect(booked.status).toBe(200);

    const loan = booked.body;
    expect(loan).toMatchObject({ principal: '120000.00', tenorMonths: 36, simulated: true });
    expect(loan.schedule).toHaveLength(36);
    expect(loan.totalInterest).toBe(buildSchedule('120000.00', loan.annualRate, 36).totalInterest);
    const app = (await call(ctx, 'get', `/applications/${joel.id}`, ctx.tokens.paolo)).body as ApplicationDto;
    expect(app).toMatchObject({ status: 'Booked', amount: '200000.00', tenorMonths: 36, offer: { amount: '120000.00', tenorMonths: 36 } });

    const history = (await call(ctx, 'get', `/applications/${joel.id}/history`, ctx.tokens.ella)).body as HistoryEntryDto[];
    expect(history.map((h) => [h.actorName, h.action, h.toStatus])).toEqual([
      ['Paolo Tan', 'Submitted', 'Submitted'],
      [expect.any(String), 'Decided: referred', 'Referred'],
      ['Paolo Tan', 'recommend', 'Recommended'],
      ['Rina Aquino', 'approve', 'Approved'],
      ['Paolo Tan', 'accept_offer', 'Offer accepted'],
      ['Marco Bautista', 'prepare_booking', 'Pending booking approval'],
      ['Ella Reyes', 'approve_booking', 'Booked'],
    ]);
    expect(history[1].actorType).toBe('system');
    expect(history[2].note).toMatchObject({ reasonCode: 'OV_MITIGATING_FACTORS', rationale: RECOMMENDATION.rationale });
    expect(history.every((h) => !Number.isNaN(Date.parse(h.createdAt)))).toBe(true);
    const replayAfter = await call(ctx, 'post', `/applications/${joel.id}/decision/replay`, ctx.tokens.paolo);
    expect(replayAfter.body.matchesStored).toBe(true);
  });

  itDb('AC-F2-21 an amount above the approver limit escalates: 403, Escalated, the entry carries amount and limit, no booking', async () => {
    await testing.createRuleSetVersion(ctx.ds, 'v3', { [SEED_IDS.rina]: '100000.00' });
    const joel2 = await created(ctx, SEED_IDS.joelApplicant, JOEL);
    expect(joel2.status).toBe('Referred');
    expect((await call(ctx, 'post', `/applications/${joel2.id}/recommendation`, ctx.tokens.paolo, RECOMMENDATION)).status).toBe(201);
    const res = await call(ctx, 'post', `/applications/${joel2.id}/approval`, ctx.tokens.rina);
    expect(res.status).toBe(403);
    expect(res.body.detail).toContain('PHP 100,000.00');
    expect(res.body.detail).toContain('PHP 120,000.00');
    expect(await statusOf(ctx, joel2.id)).toBe('Escalated');
    const history = (await call(ctx, 'get', `/applications/${joel2.id}/history`, ctx.tokens.rina)).body as HistoryEntryDto[];
    expect(history.map((h) => h.action)).toEqual(['Submitted', 'Decided: referred', 'recommend', 'escalate']);
    expect(history[3]).toMatchObject({ actorName: 'Rina Aquino', toStatus: 'Escalated', note: { amount: '120000.00', limit: '100000.00' } });
    expect((await call(ctx, 'post', `/applications/${joel2.id}/accept-offer`, ctx.tokens.paolo)).status).toBe(409);
  });
});
