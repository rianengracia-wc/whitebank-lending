import { SEED_IDS } from '@whitebank/base';
import type { LoanDto } from '@whitebank/core';
import { Ctx, MONEY2, OK, book, call, cents, created, newApplicant } from '../support';
import { approveCase, joelReferred, recBody, recommend } from '../f2/f2-support';
import { S8aCtx, boot8a, resetCollections } from '../s8a/s8a-support';
import { signIn } from '../../test-utils';

export { MONEY2, cents, call };
export { PROBLEM, caseOf, count, detail, fieldsOf, itDb, loadFeed, logContact, manila, queue, shutdown } from '../s8a/s8a-support';

export type S8bCtx = S8aCtx & { extra: { celia: string; leo: string } };

export async function boot8b(): Promise<S8bCtx> {
  const ctx = (await boot8a()) as S8bCtx;
  ctx.extra = { celia: await signIn(ctx.app, 'celia'), leo: await signIn(ctx.app, 'leo') };
  return ctx;
}

/** Collections back to the seeded state, and the missed marks of earlier tests forgotten (TRUNCATE skips the immutability trigger). */
export async function resetB(ctx: S8bCtx): Promise<void> {
  await resetCollections(ctx);
  const t = (await ctx.ds.query(`SELECT to_regclass('sim_missed_installments') AS t`))[0].t;
  if (t) await ctx.ds.query(`TRUNCATE sim_missed_installments`);
}

export interface Booked {
  applicationId: string;
  accountNumber: string;
  loan: LoanDto;
  name: string;
}

async function loanOf(ctx: Ctx, applicationId: string, name: string): Promise<Booked> {
  const res = await call(ctx, 'get', `/applications/${applicationId}/loan`, ctx.tokens.ella);
  if (res.status !== 200) throw new Error(`loan read failed with ${res.status}`);
  const loan = res.body as LoanDto;
  return { applicationId, accountNumber: loan.accountNumber, loan, name };
}

/** Maria through F1: PHP 150,000.00 over 24 months, booked. The applicant carries Maria's customer and name. */
export async function bookMaria(ctx: Ctx): Promise<Booked> {
  const app = await created(ctx, await newApplicant(ctx, SEED_IDS.mariaCustomer, 'Maria Santos'));
  const acc = await call(ctx, 'post', `/applications/${app.id}/accept-offer`, ctx.tokens.paolo);
  if (!OK.includes(acc.status)) throw new Error(`accept failed ${acc.status}`);
  const res = await book(ctx, app.id);
  if (!OK.includes(res.status)) throw new Error(`book failed ${res.status}: ${JSON.stringify(res.body)}`);
  return loanOf(ctx, app.id, 'Maria Santos');
}

/** Joel through F2: referred, counter-offer 120,000.00 over 36 months, approved, accepted, booked. */
export async function bookJoel(ctx: Ctx): Promise<Booked> {
  const app = await joelReferred(ctx);
  for (const r of [await recommend(ctx, app.id, recBody()), await approveCase(ctx, app.id), await call(ctx, 'post', `/applications/${app.id}/accept-offer`, ctx.tokens.paolo)]) {
    if (!OK.includes(r.status)) throw new Error(`joel step failed ${r.status}: ${JSON.stringify(r.body)}`);
  }
  const res = await book(ctx, app.id);
  if (!OK.includes(res.status)) throw new Error(`book failed ${res.status}: ${JSON.stringify(res.body)}`);
  return loanOf(ctx, app.id, 'Joel Reyes');
}

/** token is required: pass null for "no token" (a default would turn undefined into a real token). */
export const mark = (ctx: Ctx, account: string, body: Record<string, unknown> | undefined, token: string | null) =>
  call(ctx, 'post', `/dev/booked-loans/${account}/missed-installments`, token ?? undefined, body);
export const listBooked = (ctx: Ctx, token: string | null) => call(ctx, 'get', '/dev/booked-loans', token ?? undefined);

export const fmt = (c: bigint): string => `${c / 100n}.${String(c % 100n).padStart(2, '0')}`;

/** Stored marks (all, or one account). -1 when the table does not exist yet, so every "nothing stored" check fails for the right reason. */
export const missedCount = async (ctx: Ctx, account: string | null): Promise<number> => {
  const t = (await ctx.ds.query(`SELECT to_regclass('sim_missed_installments') AS t`))[0].t;
  if (!t) return -1;
  const rows = account
    ? await ctx.ds.query(`SELECT count(*)::int AS n FROM sim_missed_installments WHERE account_number = $1`, [account])
    : await ctx.ds.query(`SELECT count(*)::int AS n FROM sim_missed_installments`);
  return rows[0].n;
};

/** The core schedule's figures for a set of missed installment numbers: overdue sum and balance before the earliest. */
export function expected(loan: LoanDto, missed: number[]) {
  const sorted = [...missed].sort((a, b) => a - b);
  const overdue = fmt(sorted.reduce((a, n) => a + cents(loan.schedule[n - 1].instalment), 0n));
  const outstanding = sorted[0] === 1 ? loan.principal : loan.schedule[sorted[0] - 2].balance;
  return { overdue, outstanding };
}

/** YYYY-MM-DD minus n days (UTC arithmetic on the date only). */
export const daysBefore = (date: string, n: number): string => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10);
};
export const TODAY = '2026-11-30'; // the date of MONDAY_10 in Manila

export const setDay = (ctx: S8bCtx, date: string) => ctx.clock.set(`${date}T10:00:00+08:00`);

export const caseByAccount = async (ctx: S8bCtx, account: string) => {
  const items = ((await call(ctx, 'get', '/collections/queue', ctx.tokens.jun)).body.items ?? []) as { accountNumber: string; id: string; [k: string]: unknown }[];
  return items.find((c) => c.accountNumber === account);
};
