/**
 * S5b acceptance: the simulated OCR reads a proof of income.
 * Covers: AC-S5B-01 (S), AC-S5B-02 (S), AC-S5B-03 (S, both sides of the 10% boundary), AC-S5B-07 (I),
 * AC-S5A-18 and AC-S5A-20 as modified by S5b.
 * Money is compared as decimal strings. Maria declares 90,000.00.
 */
import { resetSwitches } from '../../test-utils';
import {
  NOT_READ_TYPES, S3Ctx, boot5, call, checkEntries, checkOf, checkRows, decisionOf, group, history, itDb, newCase, payslip, payslipWith, putIncome, put, recordRow,
  review, shutdown, statusOf, upload, viewOk,
} from './s5b-support';

describe('S5b acceptance: extraction', () => {
  let ctx: S3Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot5();
  });
  beforeEach(async () => {
    if (ctx) await resetSwitches(ctx.app);
  });
  afterAll(async () => {
    if (ctx) await resetSwitches(ctx.app);
    await shutdown(ctx);
  });

  itDb('AC-S5B-01 a proof of income stating 90,000.00 is read: 201 and a matching simulated check on the version', async () => {
    const id = await newCase(ctx);
    const res = await upload(ctx, id, 'proof_of_income', payslip('90,000.00'));
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ documentType: 'proof_of_income', version: 1 });
    const check = await checkOf(ctx, id, 1);
    expect(check).toMatchObject({ outcome: 'matches', statedMonthlyIncome: '90000.00', declaredMonthlyIncome: '90000.00', difference: '0.00', simulated: true });
    expect(Number.isNaN(Date.parse(check!.checkedAt))).toBe(false);
    expect(await checkRows(ctx, id)).toHaveLength(1);
  });

  itDb('AC-S5B-01 the upload answer has the same shape as for any other type (no check inside it)', async () => {
    const id = await newCase(ctx);
    const other = await upload(ctx, id, 'valid_id', payslip('90,000.00'));
    const income = await upload(ctx, id, 'proof_of_income', payslip('90,000.00'));
    expect(Object.keys(income.body).sort()).toEqual(Object.keys(other.body).sort());
  });

  itDb('AC-S5B-01 a stated 120,000.00 against 90,000.00 is a mismatch with the signed difference 30000.00', async () => {
    const id = await newCase(ctx);
    await putIncome(ctx, id, payslip('120,000.00'));
    expect(await checkOf(ctx, id, 1)).toMatchObject({ outcome: 'mismatch', statedMonthlyIncome: '120000.00', declaredMonthlyIncome: '90000.00', difference: '30000.00', simulated: true });
  });

  itDb('AC-S5B-01 an upload without a token is 401 and creates no check', async () => {
    const id = await newCase(ctx);
    const res = await call(ctx, 'post', `/applications/${id}/documents`, undefined, {
      documentType: 'proof_of_income', fileName: 'p.pdf', contentBase64: payslip('120,000.00').toString('base64'),
    });
    expect(res.status).toBe(401);
    expect(await checkRows(ctx, id)).toHaveLength(0);
  });

  for (const type of NOT_READ_TYPES) {
    itDb(`AC-S5B-02 a ${type} containing an income line is stored as in S5a and creates no check`, async () => {
      const id = await newCase(ctx);
      const v = await put(ctx, id, type, payslip('120,000.00'));
      expect(v.incomeCheck).toBeUndefined();
      const g = group(await viewOk(ctx, id), type);
      expect(g?.versions).toHaveLength(1);
      expect(g?.versions[0].incomeCheck).toBeUndefined();
      expect(await checkRows(ctx, id)).toHaveLength(0);
      expect(await checkEntries(ctx, id)).toHaveLength(0);
      expect(await statusOf(ctx, id)).toBe('Auto-approved');
    });
  }

  describe('AC-S5B-03 the 10% boundary (declared 90,000.00)', () => {
    const cases: Array<[string, 'matches' | 'mismatch', string]> = [
      ['99,000.00', 'matches', '9000.00'],
      ['81,000.00', 'matches', '-9000.00'],
      ['99,000.01', 'mismatch', '9000.01'],
      ['80,999.99', 'mismatch', '-9000.01'],
    ];
    for (const [stated, outcome, difference] of cases) {
      itDb(`AC-S5B-03 stating ${stated} is ${outcome}`, async () => {
        const id = await newCase(ctx);
        await putIncome(ctx, id, payslip(stated));
        expect(await checkOf(ctx, id, 1)).toMatchObject({ outcome, difference, declaredMonthlyIncome: '90000.00' });
        expect(await statusOf(ctx, id)).toBe(outcome === 'matches' ? 'Auto-approved' : 'Referred');
      });
    }
  });

  describe('AC-S5B-07 a file that cannot be read is "not read"', () => {
    const cases: Array<[string, () => Buffer]> = [
      ['no income line', () => payslipWith(null)],
      ['a value that is not an amount', () => payslipWith('MONTHLY-INCOME: abc')],
    ];
    for (const [label, make] of cases) {
      itDb(`AC-S5B-07 ${label}: outcome not_read, status unchanged, verify and reject still work`, async () => {
        const id = await newCase(ctx);
        const before = JSON.stringify(await recordRow(ctx, id));
        const v1 = await putIncome(ctx, id, make());
        const check = await checkOf(ctx, id, 1);
        expect(check).toMatchObject({ outcome: 'not_read', statedMonthlyIncome: null, difference: null, simulated: true });
        expect(await statusOf(ctx, id)).toBe('Auto-approved');
        expect((await checkEntries(ctx, id)).map((e) => e.action)).toEqual(['income_check_not_read']);
        expect((await decisionOf(ctx, id)).raisedTriggers ?? []).toEqual([]);

        expect((await review(ctx, id, v1.id, { decision: 'verified' })).status).toBe(200);
        const v2 = await putIncome(ctx, id, make());
        expect((await review(ctx, id, v2.id, { decision: 'rejected', reason: 'Not legible enough to read the income' })).status).toBe(200);
        expect(await statusOf(ctx, id)).toBe('Auto-approved');
        expect(JSON.stringify(await recordRow(ctx, id))).toBe(before);
      });
    }
  });

  itDb('AC-S5A-18 (as modified) the version record holds no extracted value; the figure is only in the income check beside it', async () => {
    const id = await newCase(ctx);
    await putIncome(ctx, id, payslip('90,000.00'));
    await put(ctx, id, 'valid_id');
    const versions = [...(await viewOk(ctx, id)).required, ...(await viewOk(ctx, id)).additional].flatMap((g) => g.versions);
    expect(versions.length).toBeGreaterThanOrEqual(2);
    const allowed = ['id', 'documentType', 'version', 'fileName', 'mediaType', 'sizeBytes', 'sha256', 'scanVerdict', 'scanSimulated', 'uploadedByName', 'createdAt', 'retainUntil', 'review', 'incomeCheck'];
    for (const v of versions) {
      for (const k of Object.keys(v)) expect(allowed).toContain(k);
      if (v.documentType !== 'proof_of_income') expect(v).not.toHaveProperty('incomeCheck');
      expect(JSON.stringify({ ...v, incomeCheck: undefined })).not.toMatch(/90000|90,000/);
    }
    const cols: Array<{ column_name: string }> = await ctx.ds.query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'document_versions'`);
    for (const c of cols) expect(c.column_name).not.toMatch(/income|extract|ocr|stated/i);
  });

  itDb('AC-S5A-20 (as modified) verifying then rejecting a matched proof of income on an Auto-approved case leaves the status and the decision record', async () => {
    const id = await newCase(ctx);
    const before = JSON.stringify(await recordRow(ctx, id));
    const v = await putIncome(ctx, id, payslip('90,000.00'));
    expect((await checkOf(ctx, id, 1))?.outcome).toBe('matches');
    expect((await review(ctx, id, v.id, { decision: 'verified' })).status).toBe(200);
    expect((await review(ctx, id, v.id, { decision: 'rejected', reason: 'Figures could not be confirmed' })).status).toBe(200);
    expect(await statusOf(ctx, id)).toBe('Auto-approved');
    expect(JSON.stringify(await recordRow(ctx, id))).toBe(before);
    expect((await history(ctx, id)).every((e) => e.toStatus !== 'Referred')).toBe(true);
  });
});
