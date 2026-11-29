/**
 * S5a acceptance: versioned immutable storage, download, retention.
 * Covers: AC-S5A-09 (S), AC-S5A-10 (concurrent), AC-S5A-11 (U, DB test), AC-S5A-12 (S, U), AC-S5A-23 (S, I).
 * Not covered: AC-S5A-23 "a version whose retain_until has passed in the test clock": the API has no clock switch and
 * rows are append-only, so a past retain_until cannot be built; the test deletes a version right after upload instead.
 */
import { randomUUID } from 'node:crypto';
import type { DocumentContentDto } from '@whitebank/core';
import { S3Ctx, S3User, boot5, call, download, group, itDb, joelReferred, newCase, pdf, png, put, review, shutdown, sha256, upload, versionRows, viewOk } from './s5a-support';

const YEAR_MS = 365 * 24 * 3600 * 1000;
/** Years between two ISO times, rounded; leap days and time zones do not move it by half a year. */
const yearsBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / YEAR_MS);

describe('S5a acceptance: storage', () => {
  let ctx: S3Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot5();
  });
  afterAll(() => shutdown(ctx));

  itDb('AC-S5A-09 a second upload of the same type is version 2, version 1 stays listed with unchanged bytes', async () => {
    const id = await newCase(ctx);
    const one = pdf('one');
    const two = png('two');
    const v1 = await put(ctx, id, 'valid_id', one);
    const v2 = await put(ctx, id, 'valid_id', two, 'second.png');
    expect(v2.version).toBe(2);
    expect(v2.id).not.toBe(v1.id);
    const row = group(await viewOk(ctx, id), 'valid_id');
    expect(row?.versions.map((v) => v.version)).toEqual([1, 2]); // oldest first
    const back = (await download(ctx, id, v1.id)).body as DocumentContentDto;
    expect(Buffer.from(back.contentBase64, 'base64').equals(one)).toBe(true);
    expect(sha256(Buffer.from(back.contentBase64, 'base64'))).toBe(v1.sha256);
    expect(row?.versions[0].sha256).toBe(v1.sha256);
  });

  itDb('AC-S5A-10 two proof of income uploads at the same time end as versions 1 and 2, each with its own bytes', async () => {
    const id = await newCase(ctx);
    const a = pdf('concurrent-a');
    const b = pdf('concurrent-b');
    const [ra, rb] = await Promise.all([upload(ctx, id, 'proof_of_income', a), upload(ctx, id, 'proof_of_income', b)]);
    expect([ra.status, rb.status]).toEqual([201, 201]);
    expect([ra.body.version, rb.body.version].sort()).toEqual([1, 2]);
    expect(await versionRows(ctx, id)).toBe(2);
    const versions = group(await viewOk(ctx, id), 'proof_of_income')!.versions;
    expect(versions.map((v) => v.version)).toEqual([1, 2]);
    for (const [res, bytes] of [[ra, a], [rb, b]] as const) {
      const got = (await download(ctx, id, res.body.id)).body as DocumentContentDto;
      expect(Buffer.from(got.contentBase64, 'base64').equals(bytes)).toBe(true);
    }
  });

  itDb('AC-S5A-10 five uploads at once end as versions 1 to 5, none lost, none duplicated', async () => {
    const id = await newCase(ctx);
    const res = await Promise.all([1, 2, 3, 4, 5].map((n) => upload(ctx, id, 'valid_id', pdf(`five-${n}`))));
    expect(res.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
    expect(res.map((r) => r.body.version).sort()).toEqual([1, 2, 3, 4, 5]);
    expect(await versionRows(ctx, id)).toBe(5);
  });

  describe('AC-S5A-11 no endpoint and no database path edits or deletes a version', () => {
    itDb('AC-S5A-11 PUT, PATCH and DELETE on a version and on its content are refused and the version is unchanged', async () => {
      const id = await newCase(ctx);
      const v = await put(ctx, id, 'valid_id');
      for (const method of ['put', 'patch', 'delete'] as const) {
        for (const path of [`/applications/${id}/documents/${v.id}`, `/applications/${id}/documents/${v.id}/content`, `/applications/${id}/documents`]) {
          const res = await call(ctx, method, path, ctx.tokens.paolo, method === 'delete' ? undefined : { documentType: 'other' });
          expect([404, 405]).toContain(res.status);
        }
      }
      expect(group(await viewOk(ctx, id), 'valid_id')?.versions).toEqual([v]);
    });

    itDb('AC-S5A-11 the database refuses UPDATE and DELETE on versions, content, reviews and requirements', async () => {
      const id = await newCase(ctx);
      const v = await put(ctx, id, 'valid_id');
      expect((await review(ctx, id, v.id, { decision: 'verified' })).status).toBe(200);
      for (const table of ['document_versions', 'document_blobs', 'document_reviews', 'case_document_requirements']) {
        const before = (await ctx.ds.query(`SELECT count(*)::int AS n FROM ${table}`))[0].n;
        expect(before).toBeGreaterThan(0);
        await expect(ctx.ds.query(`UPDATE ${table} SET tenant_id = tenant_id`)).rejects.toThrow(/append-only/);
        await expect(ctx.ds.query(`DELETE FROM ${table}`)).rejects.toThrow(/append-only/);
        expect((await ctx.ds.query(`SELECT count(*)::int AS n FROM ${table}`))[0].n).toBe(before);
      }
    });
  });

  describe('AC-S5A-12 download', () => {
    itDb('AC-S5A-12 the loan officer downloads the exact bytes with the stored SHA-256, media type and name', async () => {
      const id = await newCase(ctx);
      const bytes = png('download-me');
      const v = await put(ctx, id, 'valid_id', bytes, 'card.png');
      const res = await download(ctx, id, v.id);
      expect(res.status).toBe(200);
      const body = res.body as DocumentContentDto;
      const got = Buffer.from(body.contentBase64, 'base64');
      expect(got.equals(bytes)).toBe(true);
      expect(body.sha256).toBe(v.sha256);
      expect(sha256(got)).toBe(body.sha256);
      expect(body.mediaType).toBe('image/png');
      expect(body.fileName).toBe('card.png');
    });

    itDb('AC-S5A-12 loan ops downloads once the case is at Offer accepted', async () => {
      const id = await newCase(ctx);
      const v = await put(ctx, id, 'valid_id');
      expect((await download(ctx, id, v.id, 'marco')).status).toBe(403);
      await call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens.paolo);
      const res = await download(ctx, id, v.id, 'marco');
      expect(res.status).toBe(200);
      expect(res.body.sha256).toBe(v.sha256);
    });

    itDb('AC-S5A-12 the approver gets 403 on a case they cannot open yet', async () => {
      const joel = await joelReferred(ctx);
      const v = await put(ctx, joel.id, 'valid_id');
      expect((await download(ctx, joel.id, v.id, 'rina')).status).toBe(403);
    });

    for (const user of ['diane', 'demo'] as S3User[]) {
      itDb(`AC-S5A-12 ${user} gets 403`, async () => {
        const id = await newCase(ctx);
        const v = await put(ctx, id, 'valid_id');
        expect((await download(ctx, id, v.id, user)).status).toBe(403);
      });
    }

    itDb('AC-S5A-12 an unknown version id gets 404, and a version of another case is not served through this one', async () => {
      const id = await newCase(ctx);
      const other = await newCase(ctx);
      const v = await put(ctx, other, 'valid_id');
      expect((await download(ctx, id, randomUUID())).status).toBe(404);
      expect((await download(ctx, id, v.id)).status).toBe(404);
    });
  });

  describe('AC-S5A-23 retention', () => {
    itDb('AC-S5A-23 valid ID is kept 5 years and other 3 years after upload', async () => {
      const id = await newCase(ctx);
      const vid = await put(ctx, id, 'valid_id');
      const other = await put(ctx, id, 'other');
      expect(yearsBetween(vid.createdAt, vid.retainUntil)).toBe(5);
      expect(yearsBetween(other.createdAt, other.retainUntil)).toBe(3);
      const poi = await put(ctx, id, 'proof_of_income');
      expect(yearsBetween(poi.createdAt, poi.retainUntil)).toBe(5);
    });

    itDb('AC-S5A-23 the version in the view carries the same retainUntil', async () => {
      const id = await newCase(ctx);
      const v = await put(ctx, id, 'valid_id');
      expect(group(await viewOk(ctx, id), 'valid_id')?.versions[0].retainUntil).toBe(v.retainUntil);
    });

    itDb('AC-S5A-23 a delete request is refused and the version is still listed', async () => {
      const id = await newCase(ctx);
      const v = await put(ctx, id, 'other');
      const res = await call(ctx, 'delete', `/applications/${id}/documents/${v.id}`, ctx.tokens.paolo);
      expect([404, 405]).toContain(res.status);
      expect(group(await viewOk(ctx, id), 'other')?.versions.map((x) => x.id)).toEqual([v.id]);
    });
  });
});
