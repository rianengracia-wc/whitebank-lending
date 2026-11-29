import { Test } from '@nestjs/testing';
import request from 'supertest';
import { CLOCK, createDataSource, insertTestPersonas, testing } from '@whitebank/base';
import type { ApplicationDto, HistoryEntryDto } from '@whitebank/core';
import { AppModule, configureApp } from '../../app.module';
import { signIn, testAppOptions } from '../../test-utils';
import { Ctx, call, dbUrl, newApplicant } from '../support';

export * from '../support';
export { fixture, joelReferred, recBody, recommend, approveCase } from '../f2/f2-support';

export type S2bUser = 'paolo' | 'rina' | 'marco' | 'ella' | 'diane' | 'demo';
export const ALL_USERS: S2bUser[] = ['paolo', 'rina', 'marco', 'ella', 'diane', 'demo'];
export interface S2bCtx extends Ctx {
  tokens: Record<S2bUser, string>;
  /** When set, the expiry sweep believes it is this instant; null means the real time. */
  clock: { at: Date | null };
}

/** Like boot3, with the sweep clock replaceable so the expiry boundary can be tested to the millisecond. */
export async function boot2b(): Promise<S2bCtx> {
  if (!dbUrl) throw new Error('DATABASE_URL is required');
  const ds = createDataSource(dbUrl);
  await ds.initialize();
  await testing.resetAndSeed(ds);
  await insertTestPersonas(ds);
  const clock: S2bCtx['clock'] = { at: null };
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.register(testAppOptions(dbUrl))] })
    .overrideProvider(CLOCK)
    .useValue({ now: () => clock.at ?? new Date() })
    .compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  for (let i = 0; i < 100; i++) {
    if ((await request(app.getHttpServer()).get('/health')).status === 200) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  const tokens = {} as Record<S2bUser, string>;
  for (const u of ALL_USERS) tokens[u] = await signIn(app, u);
  return { app, ds, tokens, clock };
}

export const REASON = 'Borrower found another lender';

export const withdraw = (ctx: Ctx, id: string, body: unknown = { reason: REASON }, user: S2bUser = 'paolo') =>
  call(ctx, 'post', `/applications/${id}/withdraw`, (ctx.tokens as Record<string, string>)[user], body);
export const cancel = (ctx: Ctx, id: string, body: unknown = { reason: REASON }, user: S2bUser = 'paolo') =>
  call(ctx, 'post', `/applications/${id}/cancel`, (ctx.tokens as Record<string, string>)[user], body);

export const historyOf = async (ctx: Ctx, id: string): Promise<HistoryEntryDto[]> => (await call(ctx, 'get', `/applications/${id}/history`, ctx.tokens.paolo)).body;
export const statusNow = async (ctx: Ctx, id: string): Promise<string> => ((await call(ctx, 'get', `/applications/${id}`, ctx.tokens.paolo)).body as ApplicationDto).status;
export const rowCount = async (ctx: Ctx, table: string, id: string): Promise<number> =>
  (await ctx.ds.query(`SELECT count(*)::int AS n FROM ${table} WHERE application_id = $1`, [id]))[0].n;

/** Sets the status of a fixture directly: the helper cannot build Booked, and a terminal case is easiest to prepare this way. */
export const setStatus = (ctx: Ctx, id: string, status: string) => ctx.ds.query(`UPDATE applications SET status = $2 WHERE id = $1`, [id, status]);
/** Makes an unaccepted offer expire at the given instant (a fixture has no expiry of its own). */
export const setExpiry = (ctx: Ctx, id: string, at: Date) => ctx.ds.query(`UPDATE applications SET offer_expires_at = $2 WHERE id = $1`, [id, at]);

export const freshApplicant = newApplicant;
