import { testing } from '@whitebank/base';
import type { ApplicationDto } from '@whitebank/core';
import { Ctx, boot, call, itDb, newApplicant, shutdown } from '../support';

/** The console rows show the terms in force from `offer`, so the list must carry it (design.md decision 1). Read-only guard. */
describe('S15a acceptance: GET /applications carries the offered terms', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  const make = async (status: 'Offer accepted' | 'Pending booking approval' | 'Referred' | 'Recommended') => {
    const id = await testing.createApplicationInStatus(ctx.ds, { status, amount: '200000.00', tenorMonths: 36, applicantId: await newApplicant(ctx) });
    await ctx.ds.query(`UPDATE applications SET offered_amount = '120000.00', offered_tenor_months = 36 WHERE id = $1`, [id]);
    return id;
  };
  const listed = async (id: string) => {
    const rows = (await call(ctx, 'get', '/applications', ctx.tokens.paolo)).body as ApplicationDto[];
    return rows.find((a) => a.id === id)!;
  };

  itDb('AC-S15A-07 a counter-offer case carries its offer once it is approved and accepted', async () => {
    for (const status of ['Offer accepted', 'Pending booking approval'] as const) {
      const a = await listed(await make(status));
      expect(a).toMatchObject({ amount: '200000.00', tenorMonths: 36 });
      expect(a.offer).toMatchObject({ amount: '120000.00', tenorMonths: 36 });
    }
  });

  itDb('AC-S15A-07 a case that is not yet approved has no offer, whatever its columns hold', async () => {
    for (const status of ['Referred', 'Recommended'] as const) expect((await listed(await make(status))).offer).toBeNull();
  });
});
