/**
 * S5b acceptance: the OCR can fail without losing the upload, and the ocr dev switch.
 * Covers: AC-S5B-08 (I: outage, timeout, malformed with bounded attempts; U: only the demo operator in demo mode; S).
 * Attempts are counted through the switch's `remaining` counter: with `times` = 4 for a retried mode, exactly 3 attempts
 * leave remaining 1; with `times` = 2 for malformed, exactly 1 attempt leaves remaining 1. The test app allows 3 attempts.
 */
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule, configureApp } from '../../app.module';
import { resetSwitches, setSwitch, signIn, testAppOptions } from '../../test-utils';
import { PROBLEM, S3Ctx, S3User, boot5, call, checkEntries, checkOf, decisionOf, itDb, newCase, payslip, shutdown, statusOf, upload, versionRows } from './s5b-support';

describe('S5b acceptance: ocr switch and failures', () => {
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

  const attempts: Array<[string, number, number]> = [['outage', 4, 3], ['timeout', 4, 3], ['malformed', 2, 1]];
  for (const [mode, times, used] of attempts) {
    itDb(`AC-S5B-08 with ocr at ${mode} the upload is 201, stored, "unavailable", ${used} attempt(s), no trigger and the status unchanged`, async () => {
      const id = await newCase(ctx);
      expect((await setSwitch(ctx.app, 'ocr', mode, times)).status).toBe(200);
      const res = await upload(ctx, id, 'proof_of_income', payslip('120,000.00'));
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ documentType: 'proof_of_income', version: 1 });
      expect(await versionRows(ctx, id)).toBe(1);
      expect((await state()).ocr).toEqual({ mode, remaining: times - used });
      expect(await checkOf(ctx, id, 1)).toMatchObject({ outcome: 'unavailable', statedMonthlyIncome: null, difference: null, simulated: true });
      expect(await statusOf(ctx, id)).toBe('Auto-approved');
      expect((await decisionOf(ctx, id)).raisedTriggers ?? []).toEqual([]);
      expect((await checkEntries(ctx, id)).map((e) => e.action)).toEqual(['income_check_unavailable']);
    });
  }

  itDb('AC-S5B-08 an outage that clears within the retries gives a normal read', async () => {
    const id = await newCase(ctx);
    await setSwitch(ctx.app, 'ocr', 'outage', 2);
    expect((await upload(ctx, id, 'proof_of_income', payslip('90,000.00'))).status).toBe(201);
    expect((await checkOf(ctx, id, 1))?.outcome).toBe('matches');
  });

  itDb('AC-S5B-08 with the switch at outage the virus scan and the other switches still work, and a non-income upload is untouched', async () => {
    const id = await newCase(ctx);
    await setSwitch(ctx.app, 'ocr', 'outage');
    expect((await upload(ctx, id, 'valid_id', payslip('90,000.00'))).status).toBe(201);
    expect((await checkEntries(ctx, id)).length).toBe(0);
    await setSwitch(ctx.app, 'virus_scan', 'outage');
    expect((await upload(ctx, id, 'proof_of_income', payslip('90,000.00'))).status).toBe(503);
    for (const [name, mode] of [['bureau', 'outage'], ['kyc_aml', 'timeout'], ['core', 'outage']] as const) {
      expect((await setSwitch(ctx.app, name, mode)).status).toBe(200);
      expect((await state())[name].mode).toBe(mode);
    }
  });

  for (const mode of ['outage', 'timeout', 'malformed']) {
    itDb(`AC-S5B-08 the demo operator sets ocr to ${mode}; GET /dev/simulators lists it and every other switch unchanged`, async () => {
      const before = await state();
      const res = await call(ctx, 'put', '/dev/simulators/ocr', ctx.tokens.demo, { mode });
      expect(res.status).toBe(200);
      const after = await state();
      expect(after.ocr).toEqual({ mode, remaining: null });
      for (const name of Object.keys(before).filter((n) => n !== 'ocr')) expect(after[name]).toEqual(before[name]);
      expect(Object.keys(after)).toEqual(expect.arrayContaining(['bureau', 'core', 'kyc_aml', 'ocr', 'virus_scan']));
    });
  }

  for (const user of ['paolo', 'rina', 'marco', 'ella', 'diane'] as S3User[]) {
    itDb(`AC-S5B-08 ${user} cannot change ocr: 403 and the state is unchanged`, async () => {
      const before = JSON.stringify(await state());
      const res = await call(ctx, 'put', '/dev/simulators/ocr', ctx.tokens[user], { mode: 'outage' });
      expect(res.status).toBe(403);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(JSON.stringify(await state())).toBe(before);
    });
  }

  itDb('AC-S5B-08 without a token the change is 401', async () => {
    const before = JSON.stringify(await state());
    expect((await call(ctx, 'put', '/dev/simulators/ocr', undefined, { mode: 'outage' })).status).toBe(401);
    expect(JSON.stringify(await state())).toBe(before);
  });

  itDb('AC-S5B-08 a mode that is not valid for ocr is 422 and the state is unchanged', async () => {
    const before = JSON.stringify(await state());
    for (const body of [{ mode: 'explode' }, { mode: 'failure_after_commit' }]) {
      const res = await call(ctx, 'put', '/dev/simulators/ocr', ctx.tokens.demo, body);
      expect(res.status).toBe(422);
      expect(JSON.stringify(res.body)).toContain('mode');
    }
    expect(JSON.stringify(await state())).toBe(before);
  });

  itDb('AC-S5B-08 with demo mode off even the demo operator is refused (403)', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.register({ ...testAppOptions(process.env.DATABASE_URL!), demoMode: false })],
    }).compile();
    const off = moduleRef.createNestApplication();
    configureApp(off);
    await off.init();
    try {
      for (let i = 0; i < 100 && (await request(off.getHttpServer()).get('/health')).status !== 200; i++) await new Promise((r) => setTimeout(r, 100));
      const token = await signIn(off, 'demo');
      const res = await request(off.getHttpServer()).put('/dev/simulators/ocr').set('Authorization', `Bearer ${token}`).send({ mode: 'outage' });
      expect(res.status).toBe(403);
    } finally {
      await off.close();
    }
  });
});
