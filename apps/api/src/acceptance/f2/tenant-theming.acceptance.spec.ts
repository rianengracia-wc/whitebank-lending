import { testing } from '@whitebank/base';
import type { TenantSettingsDto } from '@whitebank/core';
import { Ctx, PROBLEM, boot, call, itDb, shutdown } from './f2-support';

const FIELDS = ['dateStyle', 'currency', 'locale', 'logoUrl', 'productName', 'theme', 'timeZone', 'version'];
const THEME_KEYS = ['accent', 'accentInk', 'primary', 'ring', 'sidebar'];

describe('F2 acceptance: tenant theming', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  const config = async (user: 'paolo' | 'rina' | 'marco' | 'ella' = 'paolo') => call(ctx, 'get', '/tenant-config', ctx.tokens[user]);

  itDb('AC-PLT-01 the seeded settings are served: WhiteBank Lending, en-PH, PHP, Asia/Manila, with a version', async () => {
    const res = await config();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ productName: 'WhiteBank Lending', locale: 'en-PH', currency: 'PHP', timeZone: 'Asia/Manila', logoUrl: null });
    expect(res.body.version).toEqual(expect.any(Number));
    expect(res.body.dateStyle).toEqual(expect.stringMatching(/^(short|medium|long)$/));
  });

  itDb('AC-PLT-02 AC-PLT-04 every signed-in role gets exactly the branding and formatting fields, nothing else', async () => {
    for (const u of ['paolo', 'rina', 'marco', 'ella'] as const) {
      const res = await config(u);
      expect(res.status).toBe(200);
      const body = res.body as TenantSettingsDto;
      expect(Object.keys(body).sort()).toEqual(FIELDS);
      expect(Object.keys(body.theme).sort()).toEqual(THEME_KEYS);
      for (const c of Object.values(body.theme)) expect(c).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(JSON.stringify(body)).not.toMatch(/secret|password|token|tenant_id|bank-1/i);
    }
  });

  itDb('AC-PLT-02 the route is not open: 401 problem+json without a token or with a bad one', async () => {
    const res = await call(ctx, 'get', '/tenant-config');
    expect(res.status).toBe(401);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect((await call(ctx, 'get', '/tenant-config', 'not-a-token')).status).toBe(401);
  });

  itDb('AC-PLT-01 the latest active version wins', async () => {
    const before = (await config()).body as TenantSettingsDto;
    await testing.createTenantSettings(ctx.ds, before.version + 1, { productName: 'Latest Version Bank' });
    const after = (await config()).body as TenantSettingsDto;
    expect(after.productName).toBe('Latest Version Bank');
    expect(after.version).toBe(before.version + 1);
  });

  itDb('AC-PLT-05 two tenant settings versions give different names and accent colours over the API, with the same shape', async () => {
    const a = (await config()).body as TenantSettingsDto;
    await testing.createTenantSettings(ctx.ds, a.version + 10, {
      productName: 'Second Tenant Credit',
      theme: { ...a.theme, accent: '#0b6b3a', accentInk: '#0b5a32' },
    });
    const b = (await config('rina')).body as TenantSettingsDto;
    expect(b.productName).not.toBe(a.productName);
    expect(b.productName).toBe('Second Tenant Credit');
    expect(b.theme.accent).not.toBe(a.theme.accent);
    expect(Object.keys(b).sort()).toEqual(Object.keys(a).sort());
  });

  // AC-PLT-04 is a rendered-HTML requirement (CSS variables in the first response of the Next server layout):
  // only the shape of the tenant-config it reads is observable through the API, covered above.
  // AC-PLT-07 and AC-PLT-08 (formatters, time zone in the UI) are frontend/unit scope, not observable over the API.
});
