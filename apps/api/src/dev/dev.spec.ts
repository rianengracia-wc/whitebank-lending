import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createDataSource, testing } from '@whitebank/base';
import request from 'supertest';
import { AppModule, configureApp } from '../app.module';
import { createTestApp, resetSwitches, setSwitch, signIn, testAppOptions } from '../test-utils';

const url = process.env.DATABASE_URL;
const d = url ? describe : describe.skip;
if (!url) console.warn('WARNING: DATABASE_URL not set, SKIPPING the dev endpoint tests');

d('dev simulators endpoint', () => {
  let app: INestApplication;
  let demo: string;
  const get = (token?: string) => {
    const r = request(app.getHttpServer()).get('/dev/simulators');
    return token ? r.set('Authorization', `Bearer ${token}`) : r;
  };
  const put = (name: string, body: unknown, token = demo) =>
    request(app.getHttpServer()).put(`/dev/simulators/${name}`).set('Authorization', `Bearer ${token}`).send(body as object);

  beforeAll(async () => {
    const ds = createDataSource(url!);
    await ds.initialize();
    await testing.resetAndSeed(ds);
    await ds.destroy();
    app = await createTestApp(url!);
    demo = await signIn(app, 'demo');
  });
  beforeEach(() => resetSwitches(app));
  afterAll(() => app.close());

  it('AC-S3-24 the demo operator sets a switch and reads it back', async () => {
    const res = await setSwitch(app, 'bureau', 'outage');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ mode: 'outage', remaining: null });
    const state = await get(demo);
    expect(state.status).toBe(200);
    expect(state.body.bureau).toEqual({ mode: 'outage', remaining: null });
    expect(state.body.core).toEqual({ mode: 'off', remaining: null });
  });

  it('AC-S3-24 a call count is kept in the state', async () => {
    expect((await setSwitch(app, 'core', 'failure_after_commit', 2)).body).toEqual({ mode: 'failure_after_commit', remaining: 2 });
  });

  it('AC-S3-24 no other role can read or change a switch', async () => {
    for (const user of ['paolo', 'rina', 'marco', 'ella', 'diane'] as const) {
      const token = await signIn(app, user);
      expect((await get(token)).status).toBe(403);
      expect((await put('bureau', { mode: 'outage' }, token)).status).toBe(403);
    }
    expect((await get(demo)).body.bureau.mode).toBe('off');
  });

  it('AC-S3-24 a call without a token answers 401', async () => {
    expect((await get()).status).toBe(401);
    expect((await request(app.getHttpServer()).put('/dev/simulators/bureau').send({ mode: 'outage' })).status).toBe(401);
  });

  it('AC-S3-29 an unknown switch name is rejected and nothing changes', async () => {
    const res = await put('payments', { mode: 'outage' });
    expect([404, 422]).toContain(res.status);
    expect(res.body.detail).toMatch(/payments/);
    expect((await get(demo)).body).not.toHaveProperty('payments');
  });

  it('AC-S3-29 an unknown mode, or a mode not valid for that switch, answers 422 with the field mode', async () => {
    for (const body of [{ mode: 'explode' }, { mode: 'failure_after_commit' }]) {
      const res = await put('bureau', body);
      expect(res.status).toBe(422);
      expect(JSON.stringify(res.body)).toContain('mode');
    }
    expect((await get(demo)).body.bureau).toEqual({ mode: 'off', remaining: null });
  });

  it('AC-S3-29 a bad call count answers 422 with the field times and the state is unchanged', async () => {
    await setSwitch(app, 'bureau', 'malformed');
    for (const times of [0, 'two', 1.5]) {
      const res = await put('bureau', { mode: 'outage', times });
      expect(res.status).toBe(422);
      expect(JSON.stringify(res.body)).toContain('times');
    }
    expect((await get(demo)).body.bureau).toEqual({ mode: 'malformed', remaining: null });
  });

  it('AC-S3-24 demo mode off refuses a read and a change with a readable 403 and changes nothing', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule.register({ ...testAppOptions(url!), demoMode: false })] }).compile();
    const off = moduleRef.createNestApplication();
    configureApp(off);
    await off.init();
    try {
      for (let i = 0; i < 100 && (await request(off.getHttpServer()).get('/health')).status !== 200; i++) await new Promise((r) => setTimeout(r, 100));
      const token = await signIn(off, 'demo');
      const set = await request(off.getHttpServer()).put('/dev/simulators/bureau').set('Authorization', `Bearer ${token}`).send({ mode: 'outage' });
      expect(set.status).toBe(403);
      expect(set.body.detail).toBe('Demo mode is off: the simulator switches cannot be changed.');
      const read = await request(off.getHttpServer()).get('/dev/simulators').set('Authorization', `Bearer ${token}`);
      expect(read.status).toBe(403);
    } finally {
      await off.close();
    }
  });
});
