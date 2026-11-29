import { INestApplication } from '@nestjs/common';
import { CollectionsClock, SEED_USERS, createDataSource, seed, testing } from '@whitebank/base';
import { Ctx, call, dbUrl, shutdown } from '../support';
import { createTestApp, resetSwitches, signIn } from '../../test-utils';

export { call, shutdown };
export { itDb, PROBLEM } from '../support';

export type S8aUser = 'jun' | 'paolo' | 'rina' | 'marco' | 'ella' | 'diane' | 'demo';
export const OTHER_USERS: S8aUser[] = ['paolo', 'rina', 'marco', 'ella', 'diane', 'demo'];
export interface S8aCtx extends Omit<Ctx, 'tokens'> {
  tokens: Record<S8aUser, string>;
  clock: CollectionsClock;
}

/** A Monday at 10:00 in Manila: inside the permitted hours. */
export const MONDAY_10 = '2026-11-30T10:00:00+08:00';
/** Manila time of a given date and time. */
export const manila = (dateTime: string) => `${dateTime}+08:00`;

export async function boot8a(): Promise<S8aCtx> {
  if (!dbUrl) throw new Error('DATABASE_URL is required');
  const ds = createDataSource(dbUrl);
  await ds.initialize();
  await testing.resetAndSeed(ds);
  const app: INestApplication = await createTestApp(dbUrl);
  const tokens = {} as Record<S8aUser, string>;
  for (const u of ['jun', 'paolo', 'rina', 'marco', 'ella', 'diane', 'demo'] as const) tokens[u] = await signIn(app, u);
  return { app, ds, tokens, clock: app.get(CollectionsClock) };
}

/** Back to the seeded collections state: no cases, the four seeded loans, configuration v1, switches off, clock fixed on a Monday morning. */
export async function resetCollections(ctx: S8aCtx): Promise<void> {
  await ctx.ds.query(`TRUNCATE collection_case_history, collection_promises, collection_contacts, collection_cases RESTART IDENTITY CASCADE`);
  await ctx.ds.query(`DELETE FROM sim_delinquent_loans`);
  await ctx.ds.query(`DELETE FROM collections_config WHERE version <> 'v1'`);
  // Seeders run once per database (s4b): forget mine so it puts the four loans back.
  await ctx.ds.query(`DELETE FROM seeders WHERE name = 'collections-demo'`);
  await seed(ctx.ds);
  await resetSwitches(ctx.app);
  ctx.clock.set(MONDAY_10);
}

export const loadFeed = (ctx: S8aCtx, token = ctx.tokens.jun) => call(ctx, 'post', '/collections/feed/load', token);
export const queue = async (ctx: S8aCtx, bucket?: string) => (await call(ctx, 'get', `/collections/queue${bucket ? `?bucket=${encodeURIComponent(bucket)}` : ''}`, ctx.tokens.jun)).body;
export const caseOf = async (ctx: S8aCtx, name: string): Promise<{ id: string; [k: string]: unknown }> => {
  const items = (await queue(ctx)).items as { id: string; borrowerName: string }[];
  const found = items.find((c) => c.borrowerName === name);
  if (!found) throw new Error(`no open case for ${name}`);
  return found;
};
export const detail = async (ctx: S8aCtx, id: string) => (await call(ctx, 'get', `/collections/cases/${id}`, ctx.tokens.jun)).body;
export const logContact = (ctx: S8aCtx, id: string, body: Record<string, unknown>, token = ctx.tokens.jun) => call(ctx, 'post', `/collections/cases/${id}/contacts`, token, body);
export const count = async (ctx: S8aCtx, table: string): Promise<number> => Number((await ctx.ds.query(`SELECT count(*) AS n FROM ${table}`))[0].n);
export const fieldsOf = (body: { errors?: { field: string }[] }) => (body.errors ?? []).map((e) => e.field);

/** Replaces the simulated feed with these loans: [account, name, days past due, overdue, outstanding]. */
export async function setFeed(ctx: S8aCtx, loans: [string, string, number, string, string][]): Promise<void> {
  await ctx.ds.query(`DELETE FROM sim_delinquent_loans`);
  for (const [account, name, days, overdue, outstanding] of loans) {
    await ctx.ds.query(
      `INSERT INTO sim_delinquent_loans (tenant_id, account_number, borrower_name, days_past_due, overdue_amount, outstanding_balance) VALUES ('bank-1',$1,$2,$3,$4,$5)`,
      [account, name, days, overdue, outstanding],
    );
  }
}

export const SEED_USER_COUNT = SEED_USERS.length;
