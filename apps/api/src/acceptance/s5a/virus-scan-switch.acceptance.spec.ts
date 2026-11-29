/**
 * S5a acceptance: the virus_scan dev switch is the demo operator's only, in demo mode only.
 * Covers: AC-S5A-07 (U: five other roles 403, no token 401, demo mode off 403; S: demo operator; I: invalid mode / times).
 */
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule, configureApp } from '../../app.module';
import { resetSwitches, signIn, testAppOptions } from '../../test-utils';
import { PROBLEM, S3Ctx, S3User, boot5, call, itDb, shutdown } from './s5a-support';

describe('S5a acceptance: virus_scan dev switch', () => {
  let ctx: S3Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot5();
  });
  beforeEach(async () => {
    if (ctx) await resetSwitches(ctx.app);
  });
  afterAll(async () => {
    if (ctx) await resetSwitches(ctx.app);
    await shutdown(ctx);
  });

  const state = async () => (await call(ctx, 'get', '/dev/simulators', ctx.tokens.demo)).body;

  for (const mode of ['outage', 'timeout', 'malformed']) {
    itDb(`AC-S5A-07 the demo operator sets virus_scan to ${mode} and GET /dev/simulators shows it, the other switches unchanged`, async () => {
      const before = await state();
      const res = await call(ctx, 'put', '/dev/simulators/virus_scan', ctx.tokens.demo, { mode });
      expect(res.status).toBe(200);
      const after = await state();
      expect(after.virus_scan).toEqual({ mode, remaining: null });
      for (const name of ['bureau', 'kyc_aml', 'core']) expect(after[name]).toEqual(before[name]);
    });
  }

  itDb('AC-S5A-07 the three existing switches still work', async () => {
    for (const [name, mode] of [['bureau', 'outage'], ['kyc_aml', 'timeout'], ['core', 'outage']] as const) {
      expect((await call(ctx, 'put', `/dev/simulators/${name}`, ctx.tokens.demo, { mode })).status).toBe(200);
      expect((await state())[name].mode).toBe(mode);
    }
  });

  for (const user of ['paolo', 'rina', 'marco', 'ella', 'diane'] as S3User[]) {
    itDb(`AC-S5A-07 ${user} cannot change virus_scan: 403 and the state is unchanged`, async () => {
      const before = JSON.stringify(await state());
      const res = await call(ctx, 'put', '/dev/simulators/virus_scan', ctx.tokens[user], { mode: 'outage' });
      expect(res.status).toBe(403);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(JSON.stringify(await state())).toBe(before);
    });
  }

  itDb('AC-S5A-07 without a token the change is 401', async () => {
    const before = JSON.stringify(await state());
    expect((await call(ctx, 'put', '/dev/simulators/virus_scan', undefined, { mode: 'outage' })).status).toBe(401);
    expect(JSON.stringify(await state())).toBe(before);
  });

  itDb('AC-S5A-07 a mode that is not valid for virus_scan is 422 and the state is unchanged', async () => {
    const before = JSON.stringify(await state());
    for (const body of [{ mode: 'explode' }, { mode: 'failure_after_commit' }]) {
      const res = await call(ctx, 'put', '/dev/simulators/virus_scan', ctx.tokens.demo, body);
      expect(res.status).toBe(422);
      expect(JSON.stringify(res.body)).toContain('mode');
    }
    expect(JSON.stringify(await state())).toBe(before);
  });

  itDb('AC-S5A-07 with demo mode off even the demo operator is refused (403)', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.register({ ...testAppOptions(process.env.DATABASE_URL!), demoMode: false })],
    }).compile();
    const off = moduleRef.createNestApplication();
    configureApp(off);
    await off.init();
    try {
      for (let i = 0; i < 100 && (await request(off.getHttpServer()).get('/health')).status !== 200; i++) await new Promise((r) => setTimeout(r, 100));
      const token = await signIn(off, 'demo');
      const res = await request(off.getHttpServer()).put('/dev/simulators/virus_scan').set('Authorization', `Bearer ${token}`).send({ mode: 'outage' });
      expect(res.status).toBe(403);
    } finally {
      await off.close();
    }
  });
});
