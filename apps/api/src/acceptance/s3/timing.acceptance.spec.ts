/**
 * Local timing assertions on the test database (A25): not a load test.
 * AC-S3-31 the main read and write endpoints answer in under 500 ms at p95 (LND-NFR-002).
 * AC-S3-32 an automated decision, from submit to its stored record, takes under 60 s at p95 (LND-NFR-003).
 */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { DEMO_PASSWORD, createDataSource, insertTestPersonas, testing } from '@whitebank/base';
import { AppModule, configureApp } from '../../app.module';
import { testAppOptions, resetSwitches, setSwitch, signIn } from '../../test-utils';
import { newApplicant, personaApplicant, applicationBody } from '../support';

const itWithDb = testing.itWithDb;
const SAMPLES = 40;

/** The 95th percentile by the nearest-rank method. */
const p95 = (ms: number[]): number => [...ms].sort((a, b) => a - b)[Math.ceil(ms.length * 0.95) - 1];

describe('S3 local timing assertions', () => {
  let app: INestApplication;
  let ds: DataSource;
  let paolo: string;
  let marco: string;
  const url = process.env.DATABASE_URL ?? '';

  /** Runs `n` calls in turn and returns each one's duration in milliseconds. */
  async function time(n: number, call: (i: number) => Promise<request.Response>, expected: number[]): Promise<number[]> {
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      const t0 = performance.now();
      const res = await call(i);
      out.push(performance.now() - t0);
      expect(expected).toContain(res.status);
    }
    return out;
  }

  beforeAll(async () => {
    if (!url) return;
    ds = createDataSource(url);
    await ds.initialize();
    await testing.resetAndSeed(ds);
    await insertTestPersonas(ds);
    // The production defaults for the retry (2 s timeout, 3 attempts, 200 ms pause), not the short test settings.
    const { Test } = await import('@nestjs/testing');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.register({ ...testAppOptions(url), portTimeoutMs: 2000, portBackoffMs: 200 })],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    for (let i = 0; i < 100; i++) {
      if ((await request(app.getHttpServer()).get('/health')).status === 200) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    paolo = await signIn(app, 'paolo');
    marco = await signIn(app, 'marco');
  });
  afterAll(async () => {
    await app?.close();
    if (ds?.isInitialized) await ds.destroy();
  });
  beforeEach(async () => {
    if (app) await resetSwitches(app);
  });

  const auth = (r: request.Test, token: string) => r.set('Authorization', `Bearer ${token}`);

  itWithDb('AC-S3-31 the main read and write endpoints answer in under 500 ms at p95', async () => {
    const results: Record<string, number> = {};
    const submit = async (i: number) =>
      auth(request(app.getHttpServer()).post('/applications'), paolo).send(applicationBody(await newApplicant({ app, ds, tokens: {} as never }), { amount: '100000.00' }));

    results['POST /auth/login'] = p95(
      await time(SAMPLES, () => request(app.getHttpServer()).post('/auth/login').send({ username: 'paolo', password: DEMO_PASSWORD }), [200, 201]),
    );
    const ids: string[] = [];
    const submits = await time(
      SAMPLES,
      async (i) => {
        const res = await submit(i);
        ids.push(res.body.id as string);
        return res;
      },
      [201],
    );
    results['POST /applications'] = p95(submits);
    results['GET /applications'] = p95(await time(SAMPLES, () => auth(request(app.getHttpServer()).get('/applications'), paolo), [200]));
    results['GET /applications/{id}'] = p95(await time(SAMPLES, (i) => auth(request(app.getHttpServer()).get(`/applications/${ids[i]}`), paolo), [200]));
    results['GET /queues/referral'] = p95(await time(SAMPLES, () => auth(request(app.getHttpServer()).get('/queues/referral'), paolo), [200]));
    results['GET /queues/booking-failed'] = p95(await time(SAMPLES, () => auth(request(app.getHttpServer()).get('/queues/booking-failed'), marco), [200]));
    results['POST /applications/{id}/accept-offer'] = p95(
      await time(SAMPLES, (i) => auth(request(app.getHttpServer()).post(`/applications/${ids[i]}/accept-offer`), paolo), [200]),
    );

    console.log('AC-S3-31 p95 in ms:', JSON.stringify(results, (_k, v) => (typeof v === 'number' ? Math.round(v) : v)));
    for (const [endpoint, ms] of Object.entries(results)) expect({ endpoint, ms: ms < 500 }).toEqual({ endpoint, ms: true });
  }, 120_000);

  itWithDb('AC-S3-32 an automated decision completes in under 60 s at p95: approve, referral and decline', async () => {
    const durations: number[] = [];
    const decide = async (applicantId: string) => {
      const t0 = performance.now();
      const res = await auth(request(app.getHttpServer()).post('/applications'), paolo).send(applicationBody(applicantId));
      expect(res.status).toBe(201);
      const decision = await auth(request(app.getHttpServer()).get(`/applications/${res.body.id}/decision`), paolo);
      expect(decision.status).toBe(200);
      durations.push(performance.now() - t0);
    };
    for (let i = 0; i < 10; i++) {
      await decide(await newApplicant({ app, ds, tokens: {} as never })); // Maria: approve
      await decide(await personaApplicant({ app, ds, tokens: {} as never }, 'joel')); // thin file: referral
      await decide(await personaApplicant({ app, ds, tokens: {} as never }, 'age19')); // knockout: decline
    }
    console.log('AC-S3-32 p95 decision in ms:', Math.round(p95(durations)));
    expect(p95(durations)).toBeLessThan(60_000);
  }, 120_000);

  itWithDb('AC-S3-32 an outage decision, with the production retry settings, is still decided within 60 s', async () => {
    await setSwitch(app, 'bureau', 'outage');
    await setSwitch(app, 'kyc_aml', 'outage');
    const t0 = performance.now();
    const res = await auth(request(app.getHttpServer()).post('/applications'), paolo).send(applicationBody(await newApplicant({ app, ds, tokens: {} as never })));
    const elapsed = performance.now() - t0;
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('Referred');
    console.log('AC-S3-32 outage decision in ms:', Math.round(elapsed));
    expect(elapsed).toBeLessThan(60_000);
  }, 120_000);
});
