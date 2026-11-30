/**
 * S5b acceptance: the income-mismatch referral trigger.
 * Covers: AC-S5B-04 (S, U), AC-S5B-05 (S), AC-S5B-06 (S, six later states), AC-S5B-09 (S), AC-S5B-10 (concurrent, 3 repeats).
 * The trigger is read from the decision's `raisedTriggers`, the referral queue row's `primaryTrigger` and the history.
 */
import type { ApplicationDto, QueueRowDto } from '@whitebank/core';
import { resetSwitches } from '../../test-utils';
import {
  S3Ctx, acceptedFixture, approve, approveCase, boot5, call, checkEntries, checkOf, checkRows, decisionOf, failedBooking, fixture, itDb, joelReferred,
  newCase, payslip, prepare, putIncome, raisedCodes, recBody, recommend, recordRow, referralQueue, referredMoves, shutdown, statusOf, upload, versionRows,
  viewOk, group,
} from './s5b-support';

describe('S5b acceptance: referral trigger', () => {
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

  const listIds = async (user: 'rina' | 'marco' | 'ella') => ((await call(ctx, 'get', '/applications', ctx.tokens[user])).body as ApplicationDto[]).map((a) => a.id);

  itDb('AC-S5B-04 Maria Auto-approved plus a payslip stating 120,000.00 becomes Referred with one system history entry from Auto-approved to Referred', async () => {
    const id = await newCase(ctx);
    expect(await statusOf(ctx, id)).toBe('Auto-approved');
    await putIncome(ctx, id, payslip('120,000.00'));
    expect(await statusOf(ctx, id)).toBe('Referred');
    const moves = await referredMoves(ctx, id);
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ actorType: 'system', action: 'income_check_mismatch', simulated: true, note: { documentType: 'proof_of_income', version: 1 } });
    expect(Object.keys(moves[0].note ?? {}).sort()).toEqual(['documentType', 'version']);
  });

  itDb('AC-S5B-04 the decision lists RF_INCOME_MISMATCH with staff text, naming no stored referral trigger, and the officer queue shows it as primary', async () => {
    const id = await newCase(ctx);
    const before = JSON.stringify(await recordRow(ctx, id));
    await putIncome(ctx, id, payslip('120,000.00'));
    const d = await decisionOf(ctx, id);
    const raised = (d.raisedTriggers ?? []).find((t) => t.code === 'RF_INCOME_MISMATCH');
    expect(raised?.staffText).toEqual(expect.stringMatching(/\S/));
    expect(d.reasonCodes.map((r) => r.code).filter((c) => c.startsWith('RF_'))).toEqual([]);
    expect(JSON.stringify(await recordRow(ctx, id))).toBe(before);
    const row = (await referralQueue(ctx)).find((r: QueueRowDto) => r.applicationId === id);
    expect(row).toBeDefined();
    expect(row?.primaryTrigger).toBe('RF_INCOME_MISMATCH');
    expect(row?.referredAt).toEqual(expect.any(String));
  });

  itDb('AC-S5B-04 the approver and loan ops lists, and the approval queue, do not contain the case; the approver is refused the case (403)', async () => {
    const id = await newCase(ctx);
    await putIncome(ctx, id, payslip('120,000.00'));
    for (const u of ['rina', 'marco', 'ella'] as const) expect(await listIds(u)).not.toContain(id);
    const approvalQueue = (await call(ctx, 'get', '/queues/approval', ctx.tokens.rina)).body as QueueRowDto[];
    expect(approvalQueue.map((r) => r.applicationId)).not.toContain(id);
    expect((await call(ctx, 'get', `/applications/${id}`, ctx.tokens.rina)).status).toBe(403);
    expect((await call(ctx, 'get', '/queues/referral', ctx.tokens.rina)).status).toBe(403);
  });

  itDb('AC-S5B-04 the officer then records a recommendation and the case is Recommended', async () => {
    const id = await newCase(ctx);
    await putIncome(ctx, id, payslip('120,000.00'));
    const res = await recommend(ctx, id, recBody());
    expect([200, 201]).toContain(res.status);
    expect(await statusOf(ctx, id)).toBe('Recommended');
  });

  itDb('AC-S5B-05 Joel stays Referred with RF_THIN_FILE primary, RF_INCOME_MISMATCH is raised, the stored record is unchanged and the replay matches', async () => {
    const joel = await joelReferred(ctx);
    const beforeDecision = await decisionOf(ctx, joel.id);
    const beforeRow = JSON.stringify(await recordRow(ctx, joel.id));
    expect(beforeDecision.raisedTriggers ?? []).toEqual([]);
    await putIncome(ctx, joel.id, payslip('9,999,999.00'));
    expect(await statusOf(ctx, joel.id)).toBe('Referred');

    const d = await decisionOf(ctx, joel.id);
    expect(d.reasonCodes).toEqual(beforeDecision.reasonCodes);
    expect(d.reasonCodes[0].code).toBe('RF_THIN_FILE');
    const raised = d.raisedTriggers ?? [];
    expect(raised.map((t) => t.code)).toContain('RF_INCOME_MISMATCH');
    expect(raised.find((t) => t.code === 'RF_INCOME_MISMATCH')?.staffText).toEqual(expect.stringMatching(/\S/));
    expect(JSON.stringify(await recordRow(ctx, joel.id))).toBe(beforeRow);

    const row = (await referralQueue(ctx)).find((r) => r.applicationId === joel.id);
    expect(row?.primaryTrigger).toBe('RF_THIN_FILE');
    const app = (await call(ctx, 'get', `/applications/${joel.id}`, ctx.tokens.paolo)).body as ApplicationDto;
    expect(app.referral?.primaryTrigger).toBe('RF_THIN_FILE');

    const replay = await call(ctx, 'post', `/applications/${joel.id}/decision/replay`, ctx.tokens.paolo);
    expect(replay.status).toBe(200);
    expect(replay.body).toMatchObject({ outcome: 'refer', matchesStored: true });

    expect(await referredMoves(ctx, joel.id)).toHaveLength(0);
    const entries = await checkEntries(ctx, joel.id);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ action: 'income_check_mismatch', fromStatus: 'Referred', toStatus: 'Referred' });
  });

  describe('AC-S5B-06 a case that has gone further is flagged and not moved', () => {
    const states: Array<[string, () => Promise<string>]> = [
      ['Recommended', () => fixture(ctx, 'Recommended')],
      ['Approved', () => fixture(ctx, 'Approved')],
      ['Escalated', () => fixture(ctx, 'Escalated')],
      ['Offer accepted', () => acceptedFixture(ctx, '150000.00', 24)],
      ['Pending booking approval', () => fixture(ctx, 'Pending booking approval', { amount: '150000.00', tenorMonths: 24 })],
      ['Booking failed', () => failedBooking(ctx)],
    ];
    for (const [status, make] of states) {
      itDb(`AC-S5B-06 ${status}: the check is stored, one history entry, status unchanged`, async () => {
        const id = await make();
        expect(await statusOf(ctx, id)).toBe(status);
        const base = (await call(ctx, 'get', `/applications/${id}/history`, ctx.tokens.paolo)).body.length as number;
        await putIncome(ctx, id, payslip('120,000.00'));
        expect(await statusOf(ctx, id)).toBe(status);
        expect(await checkOf(ctx, id, 1)).toMatchObject({ outcome: 'mismatch', simulated: true });
        expect(await raisedCodes(ctx, id)).toContain('RF_INCOME_MISMATCH');
        const entries = await checkEntries(ctx, id);
        expect(entries).toHaveLength(1);
        expect(entries[0]).toMatchObject({ action: 'income_check_mismatch', fromStatus: status, toStatus: status, actorType: 'system', simulated: true });
        expect(await referredMoves(ctx, id)).toHaveLength(0);
        const after = (await call(ctx, 'get', `/applications/${id}/history`, ctx.tokens.paolo)).body.length as number;
        expect(after).toBe(base + 2); // the upload entry and the check entry
      });
    }

    itDb('AC-S5B-06 a Recommended case can still be approved after the flag', async () => {
      const id = await fixture(ctx, 'Recommended');
      await putIncome(ctx, id, payslip('120,000.00'));
      expect([200, 201]).toContain((await approveCase(ctx, id)).status);
      expect(await statusOf(ctx, id)).toBe('Approved');
    });

    itDb('AC-S5B-06 an Offer accepted case can still be prepared for booking after the flag', async () => {
      const id = await acceptedFixture(ctx, '150000.00', 24);
      await putIncome(ctx, id, payslip('120,000.00'));
      expect([200, 201]).toContain((await prepare(ctx, id)).status);
      expect(await statusOf(ctx, id)).toBe('Pending booking approval');
    });

    itDb('AC-S5B-06 a Pending booking approval case can still be approved by the second person after the flag', async () => {
      const id = await fixture(ctx, 'Pending booking approval', { amount: '150000.00', tenorMonths: 24 });
      await putIncome(ctx, id, payslip('120,000.00'));
      const res = await approve(ctx, id, `s5b-${id}`);
      expect([200, 201]).toContain(res.status);
      expect(await statusOf(ctx, id)).toBe('Booked');
    });
  });

  itDb('AC-S5B-09 each version keeps its own check, the latest is current, and the earlier ones are unchanged', async () => {
    const id = await newCase(ctx);
    await putIncome(ctx, id, payslip('90,000.00'));
    await putIncome(ctx, id, payslip('120,000.00'));
    const g = group(await viewOk(ctx, id), 'proof_of_income');
    expect(g?.versions.map((v) => v.version)).toEqual([1, 2]);
    expect(g?.versions[0].incomeCheck).toMatchObject({ outcome: 'matches', statedMonthlyIncome: '90000.00' });
    expect(g?.versions[1].incomeCheck).toMatchObject({ outcome: 'mismatch', statedMonthlyIncome: '120000.00' });
    expect(g?.versions.at(-1)?.incomeCheck?.outcome).toBe('mismatch'); // the latest version is the current check
    expect(await checkRows(ctx, id)).toHaveLength(2);
  });

  itDb('AC-S5B-09 a later matching version shows matches, is current, leaves the case Referred and RF_INCOME_MISMATCH still raised', async () => {
    const id = await newCase(ctx);
    await putIncome(ctx, id, payslip('120,000.00'));
    expect(await statusOf(ctx, id)).toBe('Referred');
    await putIncome(ctx, id, payslip('90,000.00'));
    const g = group(await viewOk(ctx, id), 'proof_of_income');
    expect(g?.versions[0].incomeCheck?.outcome).toBe('mismatch');
    expect(g?.versions[1].incomeCheck?.outcome).toBe('matches');
    expect(g?.versions.at(-1)?.incomeCheck?.outcome).toBe('matches');
    expect(await statusOf(ctx, id)).toBe('Referred');
    expect(await raisedCodes(ctx, id)).toContain('RF_INCOME_MISMATCH');
    expect((await referralQueue(ctx)).find((r) => r.applicationId === id)?.primaryTrigger).toBe('RF_INCOME_MISMATCH');
    expect(await referredMoves(ctx, id)).toHaveLength(1);
    expect((await checkEntries(ctx, id)).map((e) => e.action)).toEqual(['income_check_mismatch', 'income_check_matched']);
  });

  for (const round of [1, 2, 3]) {
    itDb(`AC-S5B-10 two parallel mismatching uploads store two checks and refer the case once (round ${round} of 3)`, async () => {
      const id = await newCase(ctx);
      const [a, b] = await Promise.all([upload(ctx, id, 'proof_of_income', payslip('120,000.00')), upload(ctx, id, 'proof_of_income', payslip('130,000.00'))]);
      expect(a.status).toBe(201);
      expect(b.status).toBe(201);
      expect([a.body.version, b.body.version].sort()).toEqual([1, 2]);
      expect(await versionRows(ctx, id)).toBe(2);
      const rows = await checkRows(ctx, id);
      expect(rows).toHaveLength(2);
      expect(new Set(rows.map((r) => r.version_id)).size).toBe(2);
      expect(rows.every((r) => r.outcome === 'mismatch')).toBe(true);
      expect(await statusOf(ctx, id)).toBe('Referred');
      expect(await referredMoves(ctx, id)).toHaveLength(1);
      expect((await checkEntries(ctx, id)).filter((e) => e.action === 'income_check_mismatch')).toHaveLength(2);
    });
  }
});
