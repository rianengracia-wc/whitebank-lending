/**
 * S5a acceptance: upload, validation, simulated virus scan, who may upload.
 * Covers: AC-S5A-04 (S), AC-S5A-05 (I, boundary at 5 MiB and 5 MiB + 1), AC-S5A-06 (S, I), AC-S5A-07 (I: outage, timeout,
 * malformed, bounded attempts), AC-S5A-08 (U, closed case 409), AC-S5A-18 (S).
 * The exact field names for a bad signature, bad base64 and oversize are not named by the specs: those tests only
 * require a 422 with a non-empty field-error list.
 */
import type { DocumentVersionDto } from '@whitebank/core';
import { resetSwitches, setSwitch } from '../../test-utils';
import {
  EICAR, MAX_DOCUMENT_BYTES, S3Ctx, S3User, acceptedMaria, book, boot5, fieldsOf, fixture, group, itDb, jpeg, newCase, pdf, pdfOfSize, png,
  put, shutdown, uniquePdf, upload, versionRows, viewOk, sha256, call,
} from './s5a-support';

describe('S5a acceptance: upload', () => {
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

  const blobs = async () => (await ctx.ds.query(`SELECT count(*)::int AS n FROM document_blobs`))[0].n as number;

  itDb('AC-S5A-04 a PDF uploaded as valid ID is stored as version 1 with uploader, size and SHA-256 and the row is Received', async () => {
    const id = await newCase(ctx);
    const bytes = pdf('first');
    const res = await upload(ctx, id, 'valid_id', bytes, 'id.pdf');
    expect(res.status).toBe(201);
    const v = res.body as DocumentVersionDto;
    expect(v).toMatchObject({ documentType: 'valid_id', version: 1, sizeBytes: bytes.length, sha256: sha256(bytes), mediaType: 'application/pdf', fileName: 'id.pdf' });
    expect(v.uploadedByName).toEqual(expect.any(String));
    expect(v.uploadedByName.length).toBeGreaterThan(0);
    expect(Number.isNaN(Date.parse(v.createdAt))).toBe(false);
    const row = group(await viewOk(ctx, id), 'valid_id');
    expect(row?.status).toBe('received');
    expect(row?.versions.map((x) => x.version)).toEqual([1]);
  });

  itDb('AC-S5A-04 JPEG and PNG are accepted, the media type is the sniffed one', async () => {
    const id = await newCase(ctx);
    expect((await put(ctx, id, 'valid_id', jpeg('x'), 'a.jpg')).mediaType).toBe('image/jpeg');
    expect((await put(ctx, id, 'proof_of_income', png('x'), 'b.png')).mediaType).toBe('image/png');
  });

  itDb('AC-S5A-04 the document type other is accepted', async () => {
    const id = await newCase(ctx);
    expect((await put(ctx, id, 'other', uniquePdf())).documentType).toBe('other');
  });

  describe('AC-S5A-05 invalid uploads are refused with 422 and nothing is stored', () => {
    const refused = async (type: string, content: Buffer | string, fileName = 'file.pdf') => {
      const id = await newCase(ctx);
      const beforeBlobs = await blobs();
      const res = await upload(ctx, id, type, content, fileName);
      expect(res.status).toBe(422);
      expect((res.body.errors ?? []).length).toBeGreaterThan(0);
      expect(await versionRows(ctx, id)).toBe(0);
      expect(await blobs()).toBe(beforeBlobs);
      expect(group(await viewOk(ctx, id), 'valid_id')?.versions ?? []).toEqual([]);
      return res;
    };

    itDb('AC-S5A-05 an unknown document type names the field documentType', async () => {
      const res = await refused('passport', uniquePdf());
      expect(fieldsOf(res.body)).toContain('documentType');
    });
    itDb('AC-S5A-05 a text file named scan.pdf is refused (judged by content, not name)', () => refused('valid_id', Buffer.from('just some text, not a pdf'), 'scan.pdf'));
    itDb('AC-S5A-05 an empty file is refused', async () => {
      const res = await refused('valid_id', '');
      expect(fieldsOf(res.body)).toContain('contentBase64');
    });
    itDb('AC-S5A-05 an empty decoded file is refused', () => refused('valid_id', Buffer.alloc(0)));
    itDb('AC-S5A-05 content that is not valid base64 is refused', () => refused('valid_id', '!!! this is not base64 ###'));
    itDb('AC-S5A-05 a file of 5 MiB plus one byte is refused', () => refused('valid_id', pdfOfSize(MAX_DOCUMENT_BYTES + 1)));
  });

  itDb('AC-S5A-05 a valid PDF of exactly 5 MiB is accepted and stored whole', async () => {
    const id = await newCase(ctx);
    const bytes = pdfOfSize(MAX_DOCUMENT_BYTES);
    const res = await upload(ctx, id, 'valid_id', bytes);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ version: 1, sizeBytes: MAX_DOCUMENT_BYTES, sha256: sha256(bytes) });
  });

  itDb('AC-S5A-05 a PDF one byte under 5 MiB is accepted', async () => {
    const id = await newCase(ctx);
    expect((await upload(ctx, id, 'valid_id', pdfOfSize(MAX_DOCUMENT_BYTES - 1))).status).toBe(201);
  });

  itDb('AC-S5A-06 a clean file is stored with scan verdict clean and simulated true', async () => {
    const v = await put(ctx, await newCase(ctx), 'valid_id');
    expect(v.scanVerdict).toBe('clean');
    expect(v.scanSimulated).toBe(true);
  });

  itDb('AC-S5A-06 a PDF containing the EICAR string is refused with 422 and nothing is stored', async () => {
    const id = await newCase(ctx);
    const beforeBlobs = await blobs();
    const res = await upload(ctx, id, 'valid_id', Buffer.concat([pdf('eicar'), Buffer.from(`\n${EICAR}\n`)]));
    expect(res.status).toBe(422);
    expect(JSON.stringify(res.body)).toMatch(/scan/i);
    expect(await versionRows(ctx, id)).toBe(0);
    expect(await blobs()).toBe(beforeBlobs);
    expect(group(await viewOk(ctx, id), 'valid_id')?.status).toBe('missing');
  });

  describe('AC-S5A-07 the scan service fails closed', () => {
    for (const mode of ['outage', 'timeout', 'malformed']) {
      itDb(`AC-S5A-07 with the scan switch at ${mode} the upload is 503 and nothing is stored`, async () => {
        const id = await newCase(ctx);
        const beforeBlobs = await blobs();
        expect((await setSwitch(ctx.app, 'virus_scan', mode)).status).toBe(200);
        const res = await upload(ctx, id, 'valid_id', uniquePdf());
        expect(res.status).toBe(503);
        expect(await versionRows(ctx, id)).toBe(0);
        expect(await blobs()).toBe(beforeBlobs);
        await resetSwitches(ctx.app);
        expect(group(await viewOk(ctx, id), 'valid_id')?.status).toBe('missing');
        expect((await upload(ctx, id, 'valid_id', uniquePdf())).status).toBe(201); // recovers when the switch is off
      });
    }

    itDb('AC-S5A-07 the scan is attempted the bounded number of times (3 in the test app): 3 failures end 503, the 4th call is clean', async () => {
      const id = await newCase(ctx);
      await setSwitch(ctx.app, 'virus_scan', 'outage', 3);
      expect((await upload(ctx, id, 'valid_id', uniquePdf())).status).toBe(503);
      expect(await versionRows(ctx, id)).toBe(0);
      expect((await upload(ctx, id, 'valid_id', uniquePdf())).status).toBe(201);
    });

    itDb('AC-S5A-07 one failed attempt is retried and the upload succeeds', async () => {
      const id = await newCase(ctx);
      await setSwitch(ctx.app, 'virus_scan', 'outage', 1);
      expect((await upload(ctx, id, 'valid_id', uniquePdf())).status).toBe(201);
    });

    itDb('AC-S5A-07 GET /dev/simulators keeps the three existing switches while virus_scan is set', async () => {
      await setSwitch(ctx.app, 'virus_scan', 'outage');
      const state = await call(ctx, 'get', '/dev/simulators', ctx.tokens.demo);
      expect(state.status).toBe(200);
      expect(state.body.virus_scan).toEqual({ mode: 'outage', remaining: null });
      for (const name of ['bureau', 'kyc_aml', 'core']) expect(state.body[name]).toEqual({ mode: 'off', remaining: null });
    });
  });

  describe('AC-S5A-08 only the loan officer uploads, only to an open case', () => {
    for (const user of ['rina', 'marco', 'ella', 'diane', 'demo'] as S3User[]) {
      itDb(`AC-S5A-08 ${user} gets 403 and nothing is stored`, async () => {
        const id = await newCase(ctx);
        const res = await upload(ctx, id, 'valid_id', uniquePdf(), 'file.pdf', user);
        expect(res.status).toBe(403);
        expect(await versionRows(ctx, id)).toBe(0);
      });
    }

    itDb('AC-S5A-08 a Declined case refuses an upload with 409 and nothing is stored', async () => {
      const id = await fixture(ctx, 'Declined');
      const res = await upload(ctx, id, 'valid_id', uniquePdf());
      expect(res.status).toBe(409);
      expect(await versionRows(ctx, id)).toBe(0);
    });

    itDb('AC-S5A-08 a Booked case refuses an upload with 409 and nothing is stored', async () => {
      const id = await acceptedMaria(ctx);
      const booked = await book(ctx, id);
      expect([200, 201]).toContain(booked.status);
      const res = await upload(ctx, id, 'valid_id', uniquePdf());
      expect(res.status).toBe(409);
      expect(await versionRows(ctx, id)).toBe(0);
    });
  });

  itDb('AC-S5A-18 a stored version holds only the type, name, media type, size, hash, scan result, uploader and time', async () => {
    const v = await put(ctx, await newCase(ctx), 'valid_id');
    const allowed = ['id', 'documentType', 'version', 'fileName', 'mediaType', 'sizeBytes', 'sha256', 'scanVerdict', 'scanSimulated', 'uploadedByName', 'createdAt', 'retainUntil', 'review'];
    expect(Object.keys(v).sort()).toEqual([...allowed].sort());
  });

  itDb('AC-S5A-19 the file name is trimmed for display and 256 characters are refused', async () => {
    const id = await newCase(ctx);
    expect((await put(ctx, id, 'valid_id', uniquePdf(), '  padded.pdf  ')).fileName).toBe('padded.pdf');
    expect((await upload(ctx, id, 'proof_of_income', uniquePdf(), `${'a'.repeat(252)}.pdf`)).status).toBe(422);
  });
});
