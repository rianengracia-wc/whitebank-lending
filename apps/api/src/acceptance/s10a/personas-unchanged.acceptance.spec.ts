import { SEED_IDS } from '@whitebank/base';
import type { DecisionDto } from '@whitebank/core';
import { Ctx, boot, call, created, itDb, joelReferred, shutdown } from '../f2/f2-support';

describe('S10a acceptance: F1, F2 and F6 decide as before', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  const decision = async (id: string) => (await call(ctx, 'get', `/applications/${id}/decision`, ctx.tokens.paolo)).body as DecisionDto;

  itDb('AC-CMP-06 Maria is Auto-approved with score 742, Joel is Referred with score 612 and RF_THIN_FILE first, Ramon is Declined', async () => {
    const maria = await created(ctx, SEED_IDS.mariaApplicant);
    expect(maria.status).toBe('Auto-approved');
    expect(await decision(maria.id)).toMatchObject({ outcome: 'auto_approve', score: 742 });

    const joel = await joelReferred(ctx);
    expect(joel.status).toBe('Referred');
    const joelDecision = await decision(joel.id);
    expect(joelDecision).toMatchObject({ outcome: 'refer', score: 612 });
    expect(joelDecision.reasonCodes[0].code).toBe('RF_THIN_FILE');
    expect(joelDecision.reasonCodes.map((r) => r.code)).not.toContain('RF_RELATED_PARTY');

    const ramon = await created(ctx, SEED_IDS.ramonApplicant, { amount: '50000.00', tenorMonths: 12 });
    expect(ramon.status).toBe('Declined');
  });
});
