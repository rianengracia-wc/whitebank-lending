/**
 * S5a acceptance: checklist tracking, summary, additional documents, documents leave the case alone.
 * Covers: AC-S5A-13 (S), AC-S5A-14 (S, I, boundary 9 / 10 characters), AC-S5A-15 (S, I), AC-S5A-16 (U),
 * AC-S5A-17 (S), AC-S5A-25 (S, U), AC-S5A-20 (S).
 */
import { randomUUID } from 'node:crypto';
import type { DocumentVersionDto } from '@whitebank/core';
import {
  S3Ctx, S3User, approveCase, boot5, group, itDb, joelReferred, newCase, put, recBody, recommend, review, shutdown, statusOf, viewOk, history, PROBLEM,
} from './s5a-support';

describe('S5a acceptance: review', () => {
  let ctx: S3Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot5();
  });
  afterAll(() => shutdown(ctx));

  itDb('AC-S5A-13 the loan officer marks the latest version Verified; the row shows Verified with reviewer and time', async () => {
    const id = await newCase(ctx);
    const v = await put(ctx, id, 'valid_id');
    const res = await review(ctx, id, v.id, { decision: 'verified' });
    expect(res.status).toBe(200);
    expect((res.body as DocumentVersionDto).review).toMatchObject({ decision: 'verified', reason: null });
    const row = group(await viewOk(ctx, id), 'valid_id')!;
    expect(row.status).toBe('verified');
    expect(row.versions[0].review?.reviewerName).toEqual(expect.stringMatching(/\S/));
    expect(Number.isNaN(Date.parse(row.versions[0].review!.createdAt))).toBe(false);
  });

  itDb('AC-S5A-13 an unknown version id gets 404 and an invalid decision gets 422', async () => {
    const id = await newCase(ctx);
    const v = await put(ctx, id, 'valid_id');
    expect((await review(ctx, id, randomUUID(), { decision: 'verified' })).status).toBe(404);
    expect((await review(ctx, id, v.id, { decision: 'maybe' })).status).toBe(422);
    expect(group(await viewOk(ctx, id), 'valid_id')?.status).toBe('received');
  });

  describe('AC-S5A-14 a rejection needs a reason of at least 10 characters', () => {
    itDb('AC-S5A-14 no reason and 5 characters and 9 characters are 422, 10 characters is Rejected with the reason', async () => {
      const id = await newCase(ctx);
      const v = await put(ctx, id, 'proof_of_income');
      for (const body of [{ decision: 'rejected' }, { decision: 'rejected', reason: 'short' }, { decision: 'rejected', reason: 'x'.repeat(9) }]) {
        const res = await review(ctx, id, v.id, body);
        expect(res.status).toBe(422);
        expect(JSON.stringify(res.body)).toContain('reason');
        expect(group(await viewOk(ctx, id), 'proof_of_income')?.status).toBe('received');
      }
      const ok = await review(ctx, id, v.id, { decision: 'rejected', reason: 'x'.repeat(10) });
      expect(ok.status).toBe(200);
      const row = group(await viewOk(ctx, id), 'proof_of_income')!;
      expect(row.status).toBe('rejected');
      expect(row.versions[0].review).toMatchObject({ decision: 'rejected', reason: 'x'.repeat(10) });
      expect(row.versions[0].review?.reviewerName).toEqual(expect.stringMatching(/\S/));
    });
  });

  itDb('AC-S5A-15 a new version resets the row to Received, version 1 keeps its rejection, reviewing version 1 is 409', async () => {
    const id = await newCase(ctx);
    const v1 = await put(ctx, id, 'proof_of_income');
    const reason = 'The payslip is cut off at the bottom';
    expect((await review(ctx, id, v1.id, { decision: 'rejected', reason })).status).toBe(200);
    expect(group(await viewOk(ctx, id), 'proof_of_income')?.status).toBe('rejected');

    const v2 = await put(ctx, id, 'proof_of_income');
    const row = group(await viewOk(ctx, id), 'proof_of_income')!;
    expect(row.status).toBe('received');
    expect(row.versions[0].review).toMatchObject({ decision: 'rejected', reason });
    expect(row.versions[1].review).toBeNull();

    for (const body of [{ decision: 'verified' }, { decision: 'rejected', reason: 'a long enough reason' }]) {
      expect((await review(ctx, id, v1.id, body)).status).toBe(409);
    }
    expect(group(await viewOk(ctx, id), 'proof_of_income')?.versions[0].review).toMatchObject({ decision: 'rejected', reason });
    expect((await review(ctx, id, v2.id, { decision: 'verified' })).status).toBe(200);
    expect(group(await viewOk(ctx, id), 'proof_of_income')?.status).toBe('verified');
  });

  describe('AC-S5A-16 only the loan officer reviews', () => {
    for (const user of ['rina', 'marco', 'ella', 'diane', 'demo'] as S3User[]) {
      itDb(`AC-S5A-16 ${user} gets 403 and the row is unchanged`, async () => {
        const id = await newCase(ctx);
        const v = await put(ctx, id, 'valid_id');
        for (const body of [{ decision: 'verified' }, { decision: 'rejected', reason: 'a long enough reason' }]) {
          const res = await review(ctx, id, v.id, body, user);
          expect(res.status).toBe(403);
          expect(res.headers['content-type']).toMatch(PROBLEM);
        }
        const row = group(await viewOk(ctx, id), 'valid_id')!;
        expect(row.status).toBe('received');
        expect(row.versions[0].review).toBeNull();
      });
    }

    itDb('AC-S5A-16 a review with no token is 401', async () => {
      const id = await newCase(ctx);
      const v = await put(ctx, id, 'valid_id');
      const res = await review(ctx, id, v.id, { decision: 'verified' }, undefined as unknown as S3User);
      expect(res.status).toBe(401);
    });
  });

  itDb('AC-S5A-17 the summary reads 1 of 3 verified and the case can still be recommended and approved', async () => {
    const joel = await joelReferred(ctx);
    const vid = await put(ctx, joel.id, 'valid_id');
    await put(ctx, joel.id, 'proof_of_income');
    const before = await viewOk(ctx, joel.id);
    expect([before.verified, before.total]).toEqual([0, 3]);
    expect((await review(ctx, joel.id, vid.id, { decision: 'verified' })).status).toBe(200);
    const after = await viewOk(ctx, joel.id);
    expect([after.verified, after.total]).toEqual([1, 3]);

    expect([200, 201]).toContain((await recommend(ctx, joel.id, recBody())).status);
    const approved = await approveCase(ctx, joel.id);
    expect([200, 201]).toContain(approved.status);
    expect(await statusOf(ctx, joel.id)).toBe('Approved');
    const still = await viewOk(ctx, joel.id);
    expect([still.verified, still.total]).toEqual([1, 3]);
  });

  itDb('AC-S5A-17 a rejected row does not count as verified', async () => {
    const id = await newCase(ctx);
    const v = await put(ctx, id, 'valid_id');
    await review(ctx, id, v.id, { decision: 'rejected', reason: 'blurry photo of the card' });
    const s = await viewOk(ctx, id);
    expect([s.verified, s.total]).toEqual([0, 2]);
  });

  describe('AC-S5A-25 documents outside the required checklist', () => {
    itDb('AC-S5A-25 a bank statement on a PHP 150,000.00 case and an other document are listed under additional, reviewable, not counted', async () => {
      const id = await newCase(ctx, { amount: '150000.00' });
      const bank = await put(ctx, id, 'bank_statement');
      const other = await put(ctx, id, 'other');
      let v = await viewOk(ctx, id);
      expect(v.additional.map((g) => g.documentType).sort()).toEqual(['bank_statement', 'other']);
      expect(v.required.map((g) => g.documentType).sort()).toEqual(['proof_of_income', 'valid_id']);
      expect(v.additional.every((g) => g.required === false && g.versions.length === 1)).toBe(true);
      expect(v.additional[0].versions[0].scanSimulated).toBe(true);
      expect(v.additional[0].versions[0].retainUntil).toEqual(expect.any(String));

      const before = (await history(ctx, id)).length;
      expect((await review(ctx, id, bank.id, { decision: 'verified' })).status).toBe(200);
      expect((await review(ctx, id, other.id, { decision: 'rejected', reason: 'unreadable scan of the page' })).status).toBe(200);
      v = await viewOk(ctx, id);
      expect(group(v, 'bank_statement')?.status).toBe('verified');
      expect(group(v, 'other')?.status).toBe('rejected');
      expect(group(v, 'other')?.versions[0].review?.reason).toBe('unreadable scan of the page');
      expect([v.verified, v.total]).toEqual([0, 2]);
      expect((await history(ctx, id)).length).toBe(before + 2);
    });

    itDb('AC-S5A-25 an employment certificate is additional on a case that does not require it', async () => {
      const id = await newCase(ctx);
      await put(ctx, id, 'employment_certificate');
      const v = await viewOk(ctx, id);
      expect(v.additional.map((g) => g.documentType)).toEqual(['employment_certificate']);
      expect(v.total).toBe(2);
    });

    itDb('AC-S5A-25 the approver cannot review an additional document (403)', async () => {
      const id = await newCase(ctx);
      const o = await put(ctx, id, 'other');
      expect((await review(ctx, id, o.id, { decision: 'verified' }, 'rina')).status).toBe(403);
      expect(group(await viewOk(ctx, id), 'other')?.status).toBe('received');
    });
  });

  itDb('AC-S5A-20 uploading and verifying leave a Referred case Referred and its decision record unchanged', async () => {
    const joel = await joelReferred(ctx);
    const snapshot = async () => JSON.stringify(await ctx.ds.query(`SELECT * FROM decision_records WHERE application_id = $1 ORDER BY id`, [joel.id]));
    const before = await snapshot();
    expect(await statusOf(ctx, joel.id)).toBe('Referred');
    const v = await put(ctx, joel.id, 'valid_id');
    await review(ctx, joel.id, v.id, { decision: 'verified' });
    const v2 = await put(ctx, joel.id, 'valid_id');
    await review(ctx, joel.id, v2.id, { decision: 'rejected', reason: 'second copy is unreadable' });
    expect(await statusOf(ctx, joel.id)).toBe('Referred');
    expect(await snapshot()).toBe(before);
  });
});
