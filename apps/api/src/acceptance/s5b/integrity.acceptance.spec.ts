/**
 * S5b acceptance: append-only checks, visibility, history entries, labels and logs.
 * Covers: AC-S5B-11 (U, DB), AC-S5B-12 (S, U), AC-S5B-13 (S), AC-S5B-14 (S, API part; the screen part is a frontend test),
 * AC-S5B-15 (S, Should).
 */
import { randomUUID } from 'node:crypto';
import { resetSwitches, setSwitch } from '../../test-utils';
import {
  S3Ctx, S3User, acceptedFixture, boot5, call, checkEntries, checkOf, checkRows, fixture, historyFull, itDb, newCase, payslip, payslipWith, putIncome, recBody,
  recommend, recordRow, shutdown, upload, view,
} from './s5b-support';

describe('S5b acceptance: integrity, visibility and history', () => {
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

  itDb('AC-S5B-11 PUT, PATCH and DELETE on any check path are refused (not 2xx) and the check is unchanged', async () => {
    const id = await newCase(ctx);
    const v = await putIncome(ctx, id, payslip('120,000.00'));
    const [row] = await checkRows(ctx, id);
    const before = JSON.stringify(await checkOf(ctx, id, 1));
    const paths = [
      `/applications/${id}/documents/${v.id}/income-check`,
      `/applications/${id}/income-checks/${row.id}`,
      `/applications/${id}/documents/${v.id}`,
      `/income-checks/${row.id}`,
    ];
    for (const path of paths) {
      for (const method of ['put', 'patch', 'delete'] as const) {
        const res = await call(ctx, method, path, ctx.tokens.paolo, method === 'delete' ? undefined : { outcome: 'matches' });
        expect(res.status).toBeGreaterThanOrEqual(400);
      }
    }
    expect(JSON.stringify(await checkOf(ctx, id, 1))).toBe(before);
    expect(await checkRows(ctx, id)).toHaveLength(1);
  });

  itDb('AC-S5B-11 a direct UPDATE or DELETE on income_checks is rejected as append-only and the row and the decision record are unchanged', async () => {
    const id = await newCase(ctx);
    const recordBefore = JSON.stringify(await recordRow(ctx, id));
    await putIncome(ctx, id, payslip('120,000.00'));
    const rowBefore = JSON.stringify(await ctx.ds.query(`SELECT to_jsonb(c) AS r FROM income_checks c WHERE application_id = $1`, [id]));
    await expect(ctx.ds.query(`UPDATE income_checks SET outcome = 'matches' WHERE application_id = $1`, [id])).rejects.toThrow(/append-only/);
    await expect(ctx.ds.query(`UPDATE income_checks SET stated_monthly_income = 1 WHERE application_id = $1`, [id])).rejects.toThrow(/append-only/);
    await expect(ctx.ds.query(`DELETE FROM income_checks WHERE application_id = $1`, [id])).rejects.toThrow(/append-only/);
    expect(JSON.stringify(await ctx.ds.query(`SELECT to_jsonb(c) AS r FROM income_checks c WHERE application_id = $1`, [id]))).toBe(rowBefore);
    expect(JSON.stringify(await recordRow(ctx, id))).toBe(recordBefore);
  });

  describe('AC-S5B-12 the check is visible with the documents, to the same roles and cases', () => {
    const docs = (id: string, user: S3User) => view(ctx, id, user);
    const checkIn = (body: { required: Array<{ versions: Array<{ incomeCheck?: unknown }> }>; additional: Array<{ versions: Array<{ incomeCheck?: unknown }> }> }) =>
      [...body.required, ...body.additional].flatMap((g) => g.versions).find((v) => v.incomeCheck)?.incomeCheck;

    itDb('AC-S5B-12 the loan officer reads the check; the approver gets 403 before the recommendation and 200 with the check after it', async () => {
      const id = await newCase(ctx);
      await putIncome(ctx, id, payslip('120,000.00'));
      const officer = await docs(id, 'paolo');
      expect(officer.status).toBe(200);
      expect(checkIn(officer.body)).toMatchObject({ outcome: 'mismatch', simulated: true });
      expect((await docs(id, 'rina')).status).toBe(403);
      expect([200, 201]).toContain((await recommend(ctx, id, recBody())).status);
      const approver = await docs(id, 'rina');
      expect(approver.status).toBe(200);
      expect(checkIn(approver.body)).toMatchObject({ outcome: 'mismatch', simulated: true });
    });

    itDb('AC-S5B-12 loan ops get 403 before Offer accepted and 200 with the check from Offer accepted', async () => {
      const approved = await fixture(ctx, 'Approved');
      await putIncome(ctx, approved, payslip('120,000.00'));
      for (const u of ['marco', 'ella'] as const) expect((await docs(approved, u)).status).toBe(403);
      const accepted = await acceptedFixture(ctx, '150000.00', 24);
      await putIncome(ctx, accepted, payslip('120,000.00'));
      for (const u of ['marco', 'ella'] as const) {
        const res = await docs(accepted, u);
        expect(res.status).toBe(200);
        expect(checkIn(res.body)).toMatchObject({ outcome: 'mismatch' });
      }
    });

    for (const user of ['diane', 'demo'] as S3User[]) {
      itDb(`AC-S5B-12 ${user} gets 403 for the documents of a case with a check`, async () => {
        const id = await acceptedFixture(ctx, '150000.00', 24);
        await putIncome(ctx, id, payslip('120,000.00'));
        expect((await docs(id, user)).status).toBe(403);
      });
    }

    itDb('AC-S5B-12 an unknown case is 404, and a call without a token is 401', async () => {
      expect((await docs(randomUUID(), 'paolo')).status).toBe(404);
      const id = await newCase(ctx);
      expect((await call(ctx, 'get', `/applications/${id}/documents`, undefined)).status).toBe(401);
    });
  });

  itDb('AC-S5B-13 a matching, mismatching, unreadable and unavailable upload add four system entries with {documentType, version} only and no figures', async () => {
    const id = await newCase(ctx);
    const LEAK = 'payslip-juan-delacruz.pdf';
    await putIncome(ctx, id, payslip('90,000.00'), LEAK);
    await putIncome(ctx, id, payslip('120,000.00'), LEAK);
    await putIncome(ctx, id, payslipWith(null), LEAK);
    await setSwitch(ctx.app, 'ocr', 'outage');
    await putIncome(ctx, id, payslip('90,000.00'), LEAK);

    const entries = await checkEntries(ctx, id);
    expect(entries.map((e) => e.action)).toEqual(['income_check_matched', 'income_check_mismatch', 'income_check_not_read', 'income_check_unavailable']);
    entries.forEach((e, i) => {
      expect(e.actorType).toBe('system');
      expect(e.simulated).toBe(true);
      expect(e.note).toEqual({ documentType: 'proof_of_income', version: i + 1 });
      expect(Object.keys(e.note ?? {}).sort()).toEqual(['documentType', 'version']);
      const text = JSON.stringify(e);
      expect(text).not.toMatch(/90000|90,000|120000|120,000|MONTHLY-INCOME/);
      expect(text).not.toContain(LEAK);
      expect(text).not.toContain('delacruz');
    });
    expect(entries.map((e) => [e.fromStatus, e.toStatus])).toEqual([
      ['Auto-approved', 'Auto-approved'], ['Auto-approved', 'Referred'], ['Referred', 'Referred'], ['Referred', 'Referred'],
    ]);
    expect((await historyFull(ctx, id)).some((e) => JSON.stringify(e).includes(LEAK))).toBe(false);
  });

  itDb('AC-S5B-14 the API check carries simulated true for every outcome that holds a reading', async () => {
    const id = await newCase(ctx);
    await putIncome(ctx, id, payslip('90,000.00'));
    await putIncome(ctx, id, payslip('120,000.00'));
    await putIncome(ctx, id, payslipWith(null));
    for (const version of [1, 2, 3]) expect((await checkOf(ctx, id, version))?.simulated).toBe(true);
    const rows: Array<{ simulated: boolean }> = await ctx.ds.query(`SELECT simulated FROM income_checks WHERE application_id = $1`, [id]);
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.simulated === true)).toBe(true);
  });

  itDb('AC-S5B-15 the log holds neither the extracted figure nor the file content', async () => {
    const id = await newCase(ctx);
    const figure = '123,456.78';
    const marker = 'IDENTIFIABLE-PAYSLIP-MARKER-77165432';
    const bytes = payslip(figure, `% ${marker}\n`);
    const lines: string[] = [];
    const sinks = [
      jest.spyOn(process.stdout, 'write').mockImplementation((c: unknown) => (lines.push(String(c)), true)),
      jest.spyOn(process.stderr, 'write').mockImplementation((c: unknown) => (lines.push(String(c)), true)),
      jest.spyOn(console, 'log').mockImplementation((...a: unknown[]) => void lines.push(a.map(String).join(' '))),
      jest.spyOn(console, 'error').mockImplementation((...a: unknown[]) => void lines.push(a.map(String).join(' '))),
      jest.spyOn(console, 'warn').mockImplementation((...a: unknown[]) => void lines.push(a.map(String).join(' '))),
    ];
    try {
      expect((await upload(ctx, id, 'proof_of_income', bytes, 'secret-payslip.pdf')).status).toBe(201);
      await setSwitch(ctx.app, 'ocr', 'outage'); // and the failing path, which logs through the error route
      expect((await upload(ctx, id, 'proof_of_income', payslip(figure, `% ${marker}\n`), 'secret-payslip.pdf')).status).toBe(201);
    } finally {
      sinks.forEach((s) => s.mockRestore());
    }
    const log = lines.join('\n');
    expect(log).toContain('/documents'); // the request was logged, so the capture works
    for (const secret of [figure, '123456.78', marker, 'MONTHLY-INCOME', bytes.toString('base64'), 'secret-payslip']) expect(log).not.toContain(secret);
  });
});
