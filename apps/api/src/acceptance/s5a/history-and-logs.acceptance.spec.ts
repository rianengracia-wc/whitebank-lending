/**
 * S5a acceptance: case history entries and what never reaches logs or storage keys.
 * Covers: AC-S5A-24 (S: upload, EICAR refusal, unreachable scan, verify, reject), AC-S5A-19 (S).
 * The history action names and note shape are not named by the specs, so entries are found by position (the entries added
 * after a known point) and checked for equal statuses, the simulated label, the type, the reason, and absence of names/content.
 * Assumes the history list is oldest first, as for the F1 history tests.
 * One spec sequence needs five entries, not four: "rejects a later version" needs a second upload first.
 */
import { resetSwitches, setSwitch } from '../../test-utils';
import { EICAR, S3Ctx, boot5, history, itDb, joelReferred, newCase, pdf, put, review, shutdown, upload, versionRows, statusOf } from './s5a-support';

const LEAK = 'statement-juan-delacruz.pdf';

describe('S5a acceptance: history and logs', () => {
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

  itDb('AC-S5A-24 upload, EICAR refusal, verify, second upload and reject each add one entry with equal before and after status', async () => {
    const joel = await joelReferred(ctx);
    const base = (await history(ctx, joel.id)).length;
    const reason = 'The second copy is not legible enough';

    const v1 = await put(ctx, joel.id, 'valid_id', pdf('one'), LEAK);
    const infected = await upload(ctx, joel.id, 'valid_id', Buffer.concat([pdf('x'), Buffer.from(EICAR)]), LEAK);
    expect(infected.status).toBe(422);
    expect((await review(ctx, joel.id, v1.id, { decision: 'verified' })).status).toBe(200);
    const v2 = await put(ctx, joel.id, 'valid_id', pdf('two'), LEAK);
    expect(v2.version).toBe(2);
    expect((await review(ctx, joel.id, v2.id, { decision: 'rejected', reason })).status).toBe(200);

    const added = (await history(ctx, joel.id)).slice(base);
    expect(added).toHaveLength(5);
    for (const e of added) {
      expect(e.fromStatus).toBe('Referred');
      expect(e.toStatus).toBe('Referred');
      expect(e.simulated).toBe(true);
      expect(e.actorName).toEqual(expect.stringMatching(/\S/));
      expect(Number.isNaN(Date.parse(e.createdAt))).toBe(false);
      const text = JSON.stringify(e);
      expect(text).toMatch(/valid[_ ]id/i);
      expect(text).not.toContain(LEAK);
      expect(text).not.toContain('statement-juan');
      expect(text).not.toContain(EICAR);
      expect(text).not.toContain(pdf('one').toString('base64'));
    }
    expect(JSON.stringify(added[1])).toMatch(/scan|refus|infect/i);
    expect(JSON.stringify(added[4])).toContain(reason);
    expect(await statusOf(ctx, joel.id)).toBe('Referred');
  });

  itDb('AC-S5A-24 an upload with an unreachable scan leaves 503, nothing stored and one entry naming the type with equal statuses', async () => {
    const joel = await joelReferred(ctx);
    const base = (await history(ctx, joel.id)).length;
    await setSwitch(ctx.app, 'virus_scan', 'outage');
    const res = await upload(ctx, joel.id, 'proof_of_income', pdf('scan-down'), LEAK);
    expect(res.status).toBe(503);
    expect(await versionRows(ctx, joel.id)).toBe(0);
    const added = (await history(ctx, joel.id)).slice(base);
    expect(added).toHaveLength(1);
    expect(added[0].fromStatus).toBe('Referred');
    expect(added[0].toStatus).toBe('Referred');
    expect(JSON.stringify(added[0])).toMatch(/proof[_ ]of[_ ]income/i);
    expect(JSON.stringify(added[0])).not.toContain(LEAK);
  });

  itDb('AC-S5A-24 an upload refused for invalid content leaves no history entry', async () => {
    const id = await newCase(ctx);
    const base = (await history(ctx, id)).length;
    expect((await upload(ctx, id, 'valid_id', Buffer.from('plain text'))).status).toBe(422);
    expect((await history(ctx, id)).length).toBe(base);
  });

  itDb('AC-S5A-19 the request log holds neither the file name nor the content, and the storage key holds no part of the name', async () => {
    const id = await newCase(ctx);
    const marker = 'IDENTIFIABLE-CONTENT-MARKER-48151623';
    const bytes = Buffer.concat([pdf('log'), Buffer.from(marker)]);
    const lines: string[] = [];
    const sinks = [
      jest.spyOn(process.stdout, 'write').mockImplementation((c: unknown) => (lines.push(String(c)), true)),
      jest.spyOn(process.stderr, 'write').mockImplementation((c: unknown) => (lines.push(String(c)), true)),
      jest.spyOn(console, 'log').mockImplementation((...a: unknown[]) => void lines.push(a.map(String).join(' '))),
      jest.spyOn(console, 'error').mockImplementation((...a: unknown[]) => void lines.push(a.map(String).join(' '))),
      jest.spyOn(console, 'warn').mockImplementation((...a: unknown[]) => void lines.push(a.map(String).join(' '))),
    ];
    try {
      expect((await upload(ctx, id, 'valid_id', bytes, '../../secret id card.pdf')).status).toBe(201);
      // and an upload that fails, which logs through the error path
      await setSwitch(ctx.app, 'virus_scan', 'outage');
      await upload(ctx, id, 'valid_id', bytes, '../../secret id card.pdf');
    } finally {
      sinks.forEach((s) => s.mockRestore());
    }
    const log = lines.join('\n');
    expect(log).toContain('/documents'); // the request itself was logged, so the capture works
    for (const secret of ['secret id card', '../../', 'secret%20id', marker, bytes.toString('base64')]) expect(log).not.toContain(secret);
    const keys: Array<{ storage_key: string }> = await ctx.ds.query(`SELECT storage_key FROM document_versions WHERE application_id = $1`, [id]);
    expect(keys).toHaveLength(1);
    for (const part of ['secret', 'card', '..', 'pdf']) expect(keys[0].storage_key.toLowerCase()).not.toContain(part);
    expect(keys[0].storage_key).not.toMatch(/\s/);
  });
});
