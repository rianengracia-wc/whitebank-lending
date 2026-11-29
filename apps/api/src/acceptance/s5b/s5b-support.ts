import type { DecisionDto, DocumentType, DocumentVersionDto, HistoryEntryDto, IncomeCheckDto, QueueRowDto } from '@whitebank/core';
import { S3Ctx, call, group, put, viewOk } from '../s5a/s5a-support';

export * from '../s5a/s5a-support';

let n = 0;
/** A minimal valid PDF, unique per call. `line` is the whole income line (null = no line at all). */
export const payslipWith = (line: string | null, extra = ''): Buffer =>
  Buffer.from(`%PDF-1.4\n% s5b-${++n}-${Date.now()}\n${line === null ? '' : `${line}\n`}${extra}%%EOF`);
/** A payslip stating `amount` (a string such as "120,000.00"). */
export const payslip = (amount: string, extra = ''): Buffer => payslipWith(`MONTHLY-INCOME: ${amount}`, extra);

/** Uploads a proof of income as the loan officer and returns the stored version (asserts 201). */
export const putIncome = (ctx: S3Ctx, id: string, bytes: Buffer, fileName = 'payslip.pdf'): Promise<DocumentVersionDto> =>
  put(ctx, id, 'proof_of_income', bytes, fileName);

/** The income check on a version of the documents view (oldest first, 1-based), or undefined. */
export async function checkOf(ctx: S3Ctx, id: string, version: number): Promise<IncomeCheckDto | undefined> {
  const g = group(await viewOk(ctx, id), 'proof_of_income');
  return g?.versions.find((v) => v.version === version)?.incomeCheck;
}

export const historyFull = async (ctx: S3Ctx, id: string): Promise<HistoryEntryDto[]> =>
  (await call(ctx, 'get', `/applications/${id}/history`, ctx.tokens.paolo)).body as HistoryEntryDto[];
export const checkEntries = async (ctx: S3Ctx, id: string): Promise<HistoryEntryDto[]> =>
  (await historyFull(ctx, id)).filter((e) => e.action.startsWith('income_check_'));
export const referredMoves = async (ctx: S3Ctx, id: string): Promise<HistoryEntryDto[]> =>
  (await historyFull(ctx, id)).filter((e) => e.fromStatus === 'Auto-approved' && e.toStatus === 'Referred');

export const decisionOf = async (ctx: S3Ctx, id: string): Promise<DecisionDto> =>
  (await call(ctx, 'get', `/applications/${id}/decision`, ctx.tokens.paolo)).body as DecisionDto;
export const raisedCodes = async (ctx: S3Ctx, id: string): Promise<string[]> => ((await decisionOf(ctx, id)).raisedTriggers ?? []).map((t) => t.code);

/** The whole stored decision record row, as JSON, for "unchanged" comparisons. */
export const recordRow = async (ctx: S3Ctx, id: string): Promise<unknown> =>
  (await ctx.ds.query(`SELECT to_jsonb(d) AS r FROM decision_records d WHERE application_id = $1 ORDER BY created_at, id`, [id])).map((x: { r: unknown }) => x.r);

export const referralQueue = async (ctx: S3Ctx): Promise<QueueRowDto[]> => (await call(ctx, 'get', '/queues/referral', ctx.tokens.paolo)).body as QueueRowDto[];
export const checkRows = async (ctx: S3Ctx, id: string): Promise<Array<{ id: string; version_id: string; outcome: string }>> =>
  ctx.ds.query(`SELECT id, version_id, outcome FROM income_checks WHERE application_id = $1 ORDER BY created_at, id`, [id]);

export const NOT_READ_TYPES: DocumentType[] = ['valid_id', 'bank_statement', 'other', 'employment_certificate'];
