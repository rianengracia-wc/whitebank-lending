import { Logger } from '@nestjs/common';
import { DEFAULT_TENANT_SETTINGS } from '@whitebank/core';
import { testing } from '@whitebank/base';
import { Ctx, boot, call, itDb, shutdown } from '../acceptance/support';

const FIELDS = ['currency', 'dateStyle', 'locale', 'logoUrl', 'productName', 'theme', 'timeZone', 'version'];

describe('tenant settings (LND-PLT-003)', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot();
  });
  afterAll(() => shutdown(ctx));
  beforeEach(async () => {
    if (ctx) await ctx.ds.query(`DELETE FROM tenant_settings WHERE version > 1`);
  });

  itDb('AC-PLT-01 the seeded WhiteBank settings are served', async () => {
    const res = await call(ctx, 'get', '/tenant-config', ctx.tokens.paolo);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      productName: 'WhiteBank Lending',
      locale: 'en-PH',
      currency: 'PHP',
      timeZone: 'Asia/Manila',
    });
    expect(typeof res.body.version).toBe('number');
  });

  itDb('AC-PLT-01 a newer active version wins', async () => {
    await testing.createTenantSettings(ctx.ds, 5, { productName: 'Other Bank' });
    const res = await call(ctx, 'get', '/tenant-config', ctx.tokens.paolo);
    expect(res.body).toMatchObject({ version: 5, productName: 'Other Bank' });
  });

  describe.each(['paolo', 'rina', 'marco', 'ella'] as const)('AC-PLT-02 %s', (user) => {
    itDb(`AC-PLT-02 ${user} gets exactly the branding fields`, async () => {
      const res = await call(ctx, 'get', '/tenant-config', ctx.tokens[user]);
      expect(res.status).toBe(200);
      expect(Object.keys(res.body).sort()).toEqual(FIELDS);
      expect(Object.keys(res.body.theme).sort()).toEqual(['accent', 'accentInk', 'primary', 'ring', 'sidebar']);
    });
  });

  itDb('AC-PLT-02 no token is 401', async () => {
    const res = await call(ctx, 'get', '/tenant-config');
    expect(res.status).toBe(401);
  });

  itDb('AC-PLT-03 a stored low-contrast record is served as the default and logged without values', async () => {
    await testing.createTenantSettings(ctx.ds, 9, { theme: { ...DEFAULT_TENANT_SETTINGS.theme, accentInk: '#e0c060' } });
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    try {
      const res = await call(ctx, 'get', '/tenant-config', ctx.tokens.paolo);
      expect(res.status).toBe(200);
      expect(res.body).toEqual(DEFAULT_TENANT_SETTINGS);
      const logged = warn.mock.calls.map((c) => String(c[0])).join('\n');
      expect(logged).toContain('contrast:accent-ink-on-paper');
      expect(logged).not.toContain('e0c060');
    } finally {
      warn.mockRestore();
    }
  });
});
