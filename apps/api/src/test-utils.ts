import { spawnSync } from 'node:child_process';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DEMO_PASSWORD } from '@whitebank/base';
import request from 'supertest';
import { AppModule, configureApp } from './app.module';
import { join } from 'node:path';

export const UNREACHABLE_URL = 'postgres://wb:topsecretpw@127.0.0.1:1/whitebank';

export const TEST_JWT_SECRET = 'a-test-secret-at-least-32-chars-long';

/** Options for AppModule.register in tests. */
export const testAppOptions = (databaseUrl: string) => ({
  databaseUrl,
  jwtSecret: TEST_JWT_SECRET,
  // Failure tests set the switches through the real endpoint, so demo mode is on; waits are short so retries stay fast.
  demoMode: true,
  portTimeoutMs: 500, // longer than a healthy simulated booking (36 inserts), so only a switched failure times out
  portMaxAttempts: 3,
  portBackoffMs: 0,
});

/**
 * Tests that need a real database: run when DATABASE_URL is set; skipped with a
 * warning locally; fail when CI is 'true' and DATABASE_URL is missing.
 */
export function itWithDb(name: string, fn: jest.ProvidesCallback): void {
  if (process.env.DATABASE_URL) return void it(name, fn);
  if (process.env.CI === 'true') {
    return void it(name, () => {
      throw new Error('DATABASE_URL is required when CI is true');
    });
  }
  console.warn(`WARNING: DATABASE_URL not set, SKIPPING database test: ${name}`);
  it.skip(name, fn);
}

/** Runs a ts file of this app in a child process (real exit code, stdout, stderr). */
export function runScript(file: string, args: string[], env: Record<string, string>) {
  return spawnSync(
    process.execPath,
    ['-r', 'ts-node/register/transpile-only', join(__dirname, file), ...args],
    { env: { ...process.env, ...env }, encoding: 'utf8', timeout: 30000, cwd: join(__dirname, '..') },
  );
}

/**
 * The whole application as the API serves it, with the data source connected. Shared by every HTTP test so they
 * compose the app the same way. Pass the test database URL; reset and seed it first with `testing.resetAndSeed`.
 */
export async function createTestApp(databaseUrl: string): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.register(testAppOptions(databaseUrl))] }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  // The data source connects in the background (the API starts without a database); wait until it is up.
  for (let i = 0; i < 100; i++) {
    const res = await request(app.getHttpServer()).get('/health');
    if (res.status === 200) return app;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('The test database did not connect in time');
}

/** Signs in as a seeded user (paolo, rina, carlos, marco, ella, diane, demo, celia, leo or jun) with the demo password and returns the token. */
export async function signIn(app: INestApplication, username: 'paolo' | 'rina' | 'carlos' | 'marco' | 'ella' | 'diane' | 'demo' | 'celia' | 'leo' | 'jun'): Promise<string> {
  const res = await request(app.getHttpServer()).post('/auth/login').send({ username, password: DEMO_PASSWORD });
  if (res.status !== 200 && res.status !== 201) throw new Error(`Sign-in as ${username} failed with ${res.status}`);
  return res.body.token as string;
}

/** Sets one simulator switch through the real endpoint, as the demo operator (the endpoint is exercised by every failure test). */
export async function setSwitch(app: INestApplication, name: 'bureau' | 'kyc_aml' | 'core' | 'virus_scan' | 'delinquency_feed' | 'ocr', mode: string, times?: number): Promise<request.Response> {
  const token = await signIn(app, 'demo');
  return request(app.getHttpServer()).put(`/dev/simulators/${name}`).set('Authorization', `Bearer ${token}`).send(times === undefined ? { mode } : { mode, times });
}

/** Puts every switch back to off; call it in beforeEach. */
export async function resetSwitches(app: INestApplication): Promise<void> {
  for (const name of ['bureau', 'kyc_aml', 'core', 'virus_scan', 'delinquency_feed', 'ocr'] as const) await setSwitch(app, name, 'off');
}

/** Submits an application as Paolo for a seeded applicant; returns the raw response so tests can assert 201 or an error. */
export async function submitApplication(
  app: INestApplication,
  body: { applicantId: string; amount?: string; tenorMonths?: number },
  token?: string,
): Promise<request.Response> {
  const t = token ?? (await signIn(app, 'paolo'));
  const product = await request(app.getHttpServer()).get('/products').set('Authorization', `Bearer ${t}`);
  return request(app.getHttpServer())
    .post('/applications')
    .set('Authorization', `Bearer ${t}`)
    .send({ productId: product.body[0].id, amount: '150000.00', tenorMonths: 24, consents: ['credit_check', 'data_processing', 'terms'], ...body });
}
