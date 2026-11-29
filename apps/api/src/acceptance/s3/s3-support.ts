import { randomUUID } from 'node:crypto';
import { createDataSource, insertTestPersonas, testing } from '@whitebank/base';
import { Ctx, call, dbUrl, newApplicant, shutdown } from '../support';
import { createTestApp, signIn } from '../../test-utils';

export * from '../support';
export { joelReferred, fixture, recBody, recommend } from '../f2/f2-support';
export { shutdown };

export type S3User = 'paolo' | 'rina' | 'marco' | 'ella' | 'diane' | 'demo';
export const ALL_USERS: S3User[] = ['paolo', 'rina', 'marco', 'ella', 'diane', 'demo'];
export interface S3Ctx extends Ctx {
  tokens: Record<S3User, string>;
}

/** Resets and seeds the test database, starts the app and signs in all six seeded users. */
export async function boot3(): Promise<S3Ctx> {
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

export const idsOf = (body: unknown): string[] =>
  (Array.isArray(body) ? body : ((body as { items?: unknown[] }).items ?? [])).map((a) => (a as { id?: string; applicationId?: string }).id ?? (a as { applicationId: string }).applicationId);
/** Number of applications paolo (who sees every case) can list: used for "no record is created". */
export async function applicationCount(ctx: S3Ctx): Promise<number> {
  return idsOf((await call(ctx, 'get', '/applications', ctx.tokens.paolo)).body).length;
}
export const fieldsOf = (body: { errors?: { field: string }[] }) => (body.errors ?? []).map((e) => e.field);
/** A Booking failed fixture (prepared by Marco, approved by Ella). */
export async function failedBooking(ctx: S3Ctx, key = `k-${randomUUID()}`): Promise<string> {
  return testing.createApplicationInStatus(ctx.ds, { status: 'Booking failed', applicantId: await newApplicant(ctx), failedBooking: { key } });
}
/** A sanctions decline escalated to Compliance (fixture). */
export async function escalated(ctx: S3Ctx): Promise<string> {
  return testing.createApplicationInStatus(ctx.ds, { status: 'Declined', escalated: true, applicantId: await newApplicant(ctx) });
}
