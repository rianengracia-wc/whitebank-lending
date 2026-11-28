import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { SEED_IDS, TENANT_ID, TEST_PERSONAS, createDataSource, insertTestPersonas, testing } from '@whitebank/base';
import type { ApplicationDto } from '@whitebank/core';
import { createTestApp, signIn } from '../test-utils';

/** Shared plumbing for the F1 acceptance suites. No assertions about behavior live here. */

export type User = 'paolo' | 'rina' | 'marco' | 'ella';
export const dbUrl = process.env.DATABASE_URL;
export const itDb = testing.itWithDb;
export const PROBLEM = /application\/problem\+json/;
export const ALL_CONSENTS = ['credit_check', 'data_processing', 'terms'];
export const OK = [200, 201];

export interface Ctx {
  app: INestApplication;
  ds: DataSource;
  tokens: Record<User, string>;
}

/** Resets and seeds the database, inserts the test personas, starts the app and signs in the four seeded users. */
export async function boot(): Promise<Ctx> {
  if (!dbUrl) throw new Error('DATABASE_URL is required');
  const ds = createDataSource(dbUrl);
  await ds.initialize();
  await testing.resetAndSeed(ds);
  await insertTestPersonas(ds);
  const app = await createTestApp(dbUrl);
  const tokens = {} as Record<User, string>;
  for (const u of ['paolo', 'rina', 'marco', 'ella'] as const) tokens[u] = await signIn(app, u);
  return { app, ds, tokens };
}

export async function shutdown(ctx?: Ctx): Promise<void> {
  await ctx?.app?.close();
  if (ctx?.ds?.isInitialized) await ctx.ds.destroy();
}

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
export function call(ctx: Ctx, method: Method, path: string, token?: string, body?: unknown, headers: Record<string, string> = {}) {
  let r = request(ctx.app.getHttpServer())[method](path);
  if (token) r = r.set('Authorization', `Bearer ${token}`);
  for (const [k, v] of Object.entries(headers)) r = r.set(k, v);
  return body === undefined ? r : r.send(body as object);
}

/** Inserts an applicant linked to a simulated customer (Maria's by default) so each test gets its own open-application slot. */
export async function newApplicant(ctx: Ctx, customerId: string = SEED_IDS.mariaCustomer, name = 'Test Applicant'): Promise<string> {
  const id = randomUUID();
  await ctx.ds.query(`INSERT INTO applicants (id, tenant_id, name, customer_id) VALUES ($1,$2,$3,$4)`, [id, TENANT_ID, name, customerId]);
  return id;
}

export const personaApplicant = (ctx: Ctx, key: keyof typeof TEST_PERSONAS) =>
  newApplicant(ctx, TEST_PERSONAS[key].customerId, TEST_PERSONAS[key].name);

export function applicationBody(applicantId: string, over: Record<string, unknown> = {}) {
  return { applicantId, productId: SEED_IDS.product, amount: '150000.00', tenorMonths: 24, consents: ALL_CONSENTS, ...over };
}

/** Creates an application as paolo and returns the raw response. */
export const createApplication = (ctx: Ctx, applicantId: string, over: Record<string, unknown> = {}) =>
  call(ctx, 'post', '/applications', ctx.tokens.paolo, applicationBody(applicantId, over));

/** Creates an application as paolo, asserts it was created and returns it. */
export async function created(ctx: Ctx, applicantId: string, over: Record<string, unknown> = {}): Promise<ApplicationDto> {
  const res = await createApplication(ctx, applicantId, over);
  if (res.status !== 201) throw new Error(`create failed with ${res.status}: ${JSON.stringify(res.body)}`);
  return res.body as ApplicationDto;
}

export const countApplications = async (ctx: Ctx, applicantId: string): Promise<number> =>
  (await ctx.ds.query(`SELECT count(*)::int AS n FROM applications WHERE applicant_id = $1`, [applicantId]))[0].n;

export const statusOf = async (ctx: Ctx, applicationId: string): Promise<string> =>
  (await ctx.ds.query(`SELECT status FROM applications WHERE id = $1`, [applicationId]))[0].status;

export const countRows = async (ctx: Ctx, table: string, applicationId: string): Promise<number> =>
  (await ctx.ds.query(`SELECT count(*)::int AS n FROM ${table} WHERE application_id = $1`, [applicationId]))[0].n;

export const historyCount = (ctx: Ctx, applicationId: string) => countRows(ctx, 'case_history', applicationId);

/** Maria creates an Auto-approved application and the officer accepts the offer. Returns the application id. */
export async function acceptedMaria(ctx: Ctx): Promise<string> {
  const app = await created(ctx, await newApplicant(ctx));
  const acc = await call(ctx, 'post', `/applications/${app.id}/accept-offer`, ctx.tokens.paolo);
  if (!OK.includes(acc.status)) throw new Error(`accept failed with ${acc.status}: ${JSON.stringify(acc.body)}`);
  return app.id;
}

/** Inserts an Offer accepted application with the given amount and tenor straight into the database (fixture). */
export async function acceptedFixture(ctx: Ctx, amount: string, tenorMonths: number): Promise<string> {
  return testing.createApplicationInStatus(ctx.ds, { status: 'Offer accepted', amount, tenorMonths, applicantId: await newApplicant(ctx) });
}

export const prepare = (ctx: Ctx, id: string, user: User = 'marco') => call(ctx, 'post', `/applications/${id}/booking`, ctx.tokens[user]);
export const approve = (ctx: Ctx, id: string, key: string | undefined, user: User = 'ella') =>
  call(ctx, 'post', `/applications/${id}/booking/approve`, ctx.tokens[user], undefined, key === undefined ? {} : { 'Idempotency-Key': key });

/** Prepares as marco and approves as ella. Returns the approval response. */
export async function book(ctx: Ctx, id: string, key = `key-${randomUUID()}`): Promise<request.Response> {
  const p = await prepare(ctx, id);
  if (!OK.includes(p.status)) throw new Error(`prepare failed with ${p.status}: ${JSON.stringify(p.body)}`);
  return approve(ctx, id, key);
}

/** Money string "1234.50" to integer centavos, string operations only (no floats). */
export function cents(value: string): bigint {
  const m = /^(\d+)\.(\d{2})$/.exec(value);
  if (!m) throw new Error(`not a two-decimal money string: ${value}`);
  return BigInt(m[1]) * 100n + BigInt(m[2]);
}
export const sumCents = (values: string[]): bigint => values.reduce((a, v) => a + cents(v), 0n);
export const MONEY2 = /^\d+\.\d{2}$/;
