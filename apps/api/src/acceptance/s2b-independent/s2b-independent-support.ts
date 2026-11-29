import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import * as base from '@whitebank/base';
import { createDataSource, insertTestPersonas, testing } from '@whitebank/base';
import type { ApplicationDto, HistoryEntryDto } from '@whitebank/core';
import { AppModule, configureApp } from '../../app.module';
import { createTestApp, signIn, testAppOptions } from '../../test-utils';
import { ALL_USERS, S3Ctx, S3User, acceptedMaria, book, call, dbUrl, fixture, statusOf } from '../s3/s3-support';
import request from 'supertest';

/** Plumbing for the independent S2b acceptance suites. No assertions about behavior live here except the shared 409 shape. */
export * from '../s3/s3-support';

export const REASON = 'Borrower found another lender';
export const RATIONALE = 'Steady income and a clean repayment record on the thin file';
export const DAY_MS = 86_400_000;

export async function boot2b(): Promise<S3Ctx> {
  if (!dbUrl) throw new Error('DATABASE_URL is required');
  const ds = createDataSource(dbUrl);
  await ds.initialize();
  await testing.resetAndSeed(ds);
  await insertTestPersonas(ds);
  const app = await createTestApp(dbUrl);
  const tokens = {} as Record<S3User, string>;
  for (const u of ALL_USERS) tokens[u] = await signIn(app, u);
  return { app, ds, tokens };
}

export interface MutableClock {
  now: Date;
}

/** Like boot2b, but the CLOCK provider of @whitebank/base reads `clock.now` (AC-S2B-15 boundary). */
export async function bootWithClock(clock: MutableClock): Promise<S3Ctx> {
  if (!dbUrl) throw new Error('DATABASE_URL is required');
  const CLOCK = (base as unknown as Record<string, unknown>).CLOCK;
  if (!CLOCK) throw new Error('@whitebank/base does not export CLOCK (frozen contract of S2b)');
  const ds = createDataSource(dbUrl);
  await ds.initialize();
  await testing.resetAndSeed(ds);
  await insertTestPersonas(ds);
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.register(testAppOptions(dbUrl))] })
    .overrideProvider(CLOCK as symbol)
    .useValue({ now: () => clock.now })
    .compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  for (let i = 0; i < 100; i++) {
    if ((await request(app.getHttpServer()).get('/health')).status === 200) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  const tokens = {} as Record<S3User, string>;
  for (const u of ALL_USERS) tokens[u] = await signIn(app, u);
  return { app, ds, tokens };
}

export const withdraw = (ctx: S3Ctx, id: string, body: unknown = { reason: REASON }, user: S3User | undefined = 'paolo') =>
  call(ctx, 'post', `/applications/${id}/withdraw`, user ? ctx.tokens[user] : undefined, body);
export const cancel = (ctx: S3Ctx, id: string, body: unknown = { reason: REASON }, user: S3User | undefined = 'paolo') =>
  call(ctx, 'post', `/applications/${id}/cancel`, user ? ctx.tokens[user] : undefined, body);

export const readCase = async (ctx: S3Ctx, id: string, user: S3User = 'paolo'): Promise<request.Response> => call(ctx, 'get', `/applications/${id}`, ctx.tokens[user]);
export const caseDto = async (ctx: S3Ctx, id: string): Promise<ApplicationDto> => (await readCase(ctx, id)).body as ApplicationDto;
export const historyOf = async (ctx: S3Ctx, id: string): Promise<HistoryEntryDto[]> =>
  (await call(ctx, 'get', `/applications/${id}/history`, ctx.tokens.paolo)).body as HistoryEntryDto[];
export const entries = (h: HistoryEntryDto[], action: string) => h.filter((e) => e.action === action);

/** Rows of a list or queue response, whether it is an array or { items }. */
export const rowsOf = (body: unknown): Record<string, unknown>[] => (Array.isArray(body) ? body : ((body as { items?: unknown[] }).items ?? [])) as Record<string, unknown>[];
export const idsIn = (body: unknown): string[] => rowsOf(body).map((r) => (r.id ?? r.applicationId) as string);

export const setOfferExpiry = (ctx: S3Ctx, id: string, when: Date) => ctx.ds.query(`UPDATE applications SET offer_expires_at = $2 WHERE id = $1`, [id, when]);
export const lapsed = (ms = 60 * 60 * 1000) => new Date(Date.now() - ms);

/** Counts of loan account, schedule and disbursement rows for an application. */
export async function loanRecords(ctx: S3Ctx, id: string): Promise<{ accounts: number; schedule: number; disbursements: number }> {
  const n = async (t: string) => (await ctx.ds.query(`SELECT count(*)::int AS n FROM ${t} WHERE application_id = $1`, [id]))[0].n as number;
  // The schedule rows hang off the loan account, they carry no application id of their own.
  const rows = (await ctx.ds.query(`SELECT count(*)::int AS n FROM sim_schedule_rows WHERE account_id IN (SELECT id FROM sim_loan_accounts WHERE application_id = $1)`, [id]))[0].n as number;
  return { accounts: await n('sim_loan_accounts'), schedule: rows, disbursements: await n('sim_disbursements') };
}
export const NO_LOAN = { accounts: 0, schedule: 0, disbursements: 0 };

/** A readable 409: a problem document with a sentence, no stack, path or SQL. */
export const expectReadable409 = (res: { status: number; body: { detail?: string } }) => {
  expect(res.status).toBe(409);
  const detail = res.body.detail ?? '';
  expect(detail.length).toBeGreaterThan(10);
  expect(JSON.stringify(res.body)).not.toMatch(/\bat\s+\S+\s*\(|\.ts\b|\.js\b|node_modules|Exception|QueryFailed|TypeORM|typeorm|SELECT |undefined|\[object/);
};

/** An auto-approved offer that has already lapsed (fixture with offer_expires_at in the past, not yet swept). */
export async function lapsedOffer(ctx: S3Ctx, status: 'Auto-approved' | 'Approved' = 'Auto-approved'): Promise<string> {
  const id = await fixture(ctx, status);
  await setOfferExpiry(ctx, id, lapsed());
  return id;
}

/** A case that has been closed through the API (kind) or expired by a read. Returns the id. */
export async function terminalCase(ctx: S3Ctx, kind: 'Withdrawn' | 'Cancelled' | 'Expired', from: 'Referred' | 'Recommended' | 'Offer accepted' | 'Pending booking approval' = 'Recommended'): Promise<string> {
  if (kind === 'Expired') {
    const id = await lapsedOffer(ctx);
    expect((await readCase(ctx, id)).status).toBe(200); // the read applies the expiry
    expect(await statusOf(ctx, id)).toBe('Expired');
    return id;
  }
  const id = await fixture(ctx, from);
  const res = await (kind === 'Withdrawn' ? withdraw(ctx, id) : cancel(ctx, id));
  if (res.status !== 200) throw new Error(`closing failed with ${res.status}: ${JSON.stringify(res.body)}`);
  return id;
}

/** A Booked case through the API (maria accepted, prepared by marco, approved by ella). */
export async function bookedCase(ctx: S3Ctx): Promise<string> {
  const id = await acceptedMaria(ctx);
  const res = await book(ctx, id, `key-${randomUUID()}`);
  if (![200, 201].includes(res.status)) throw new Error(`booking failed with ${res.status}`);
  return id;
}

