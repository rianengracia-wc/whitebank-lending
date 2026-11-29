/**
 * S5a acceptance: the checklist per product and who may read documents.
 * Covers: AC-S5A-01 (S, boundaries 150,000.00 / 150,000.01 and 1 / 0 years), AC-S5A-02 (S), AC-S5A-03 (S, U, 401).
 * Not covered: "no stored decision means the row is included" (every API-created case has a decision record and the
 * decision records are append-only, so a case without one cannot be built from a test without touching the fixtures).
 */
import { randomUUID } from 'node:crypto';
import { S3Ctx, S3User, boot5, call, group, itDb, joelReferred, newCase, personaApplicant, recBody, recommend, requiredTypes, shutdown, upload, uniquePdf, view, viewOk, created, PROBLEM } from './s5a-support';

const BASE = ['proof_of_income', 'valid_id'];

describe('S5a acceptance: checklist and visibility', () => {
  let ctx: S3Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot5();
  });
  afterAll(() => shutdown(ctx));

  itDb('AC-S5A-01 Maria at PHP 150,000.00 sees valid ID and proof of income only, every row Missing', async () => {
    const v = await viewOk(ctx, await newCase(ctx, { amount: '150000.00' }));
    expect(requiredTypes(v)).toEqual(BASE);
    expect(v.required.every((g) => g.status === 'missing' && g.versions.length === 0)).toBe(true);
    expect(v.additional).toEqual([]);
    expect(v.verified).toBe(0);
    expect(v.total).toBe(2);
    expect(v.checklistVersion).toBe('v1');
  });

  itDb('AC-S5A-01 PHP 150,000.01 adds the bank statement (boundary just above 150,000.00)', async () => {
    const v = await viewOk(ctx, await newCase(ctx, { amount: '150000.01' }));
    expect(requiredTypes(v)).toEqual(['bank_statement', ...BASE]);
    expect(v.required.every((g) => g.status === 'missing')).toBe(true);
    expect(v.total).toBe(3);
  });

  itDb('AC-S5A-01 Joel at PHP 200,000.00 sees at least three rows including the bank statement', async () => {
    const joel = await joelReferred(ctx);
    const v = await viewOk(ctx, joel.id);
    expect(v.required.length).toBeGreaterThanOrEqual(3);
    expect(requiredTypes(v)).toEqual(expect.arrayContaining(['bank_statement', ...BASE]));
    expect(v.required.every((g) => g.status === 'missing')).toBe(true);
  });

  itDb('AC-S5A-01 the employment certificate shows only for 0 years of employment, not for 1 year', async () => {
    const oneYear = (await created(ctx, await personaApplicant(ctx, 'referBand'))).id;
    const noYears = (await created(ctx, await personaApplicant(ctx, 'score700'))).id;
    expect(requiredTypes(await viewOk(ctx, oneYear))).toEqual(BASE);
    expect(requiredTypes(await viewOk(ctx, noYears))).toEqual(['employment_certificate', ...BASE]);
  });

  itDb('AC-S5A-01 reading a case twice returns the same rows', async () => {
    const id = await newCase(ctx);
    expect(await viewOk(ctx, id)).toEqual(await viewOk(ctx, id));
  });

  itDb('AC-S5A-02 a case keeps the checklist version in force when it was created, even when opened first after v2 exists', async () => {
    const first = await newCase(ctx);
    await new Promise((r) => setTimeout(r, 50));
    const v2 = [{ documentType: 'valid_id', label: 'Valid ID', condition: { kind: 'always' } }];
    await ctx.ds.query(
      `INSERT INTO document_checklists (tenant_id, product_id, version, items, created_at)
       SELECT tenant_id, product_id, 'v2', $1::jsonb, now() FROM document_checklists WHERE version = 'v1'`,
      [JSON.stringify(v2)],
    );
    await new Promise((r) => setTimeout(r, 50));
    const second = await newCase(ctx);

    const a = await viewOk(ctx, first); // first opened only now
    expect(a.checklistVersion).toBe('v1');
    expect(requiredTypes(a)).toEqual(BASE);
    const b = await viewOk(ctx, second);
    expect(b.checklistVersion).toBe('v2');
    expect(requiredTypes(b)).toEqual(['valid_id']);
    expect((await viewOk(ctx, first)).checklistVersion).toBe('v1');
  });

  describe('AC-S5A-03 visibility', () => {
    const forbidden = async (id: string, user: S3User) => {
      const res = await view(ctx, id, user);
      expect(res.status).toBe(403);
      expect(res.headers['content-type']).toMatch(PROBLEM);
    };

    itDb('AC-S5A-03 the loan officer reads the documents of a Submitted case with an uploaded document', async () => {
      const id = await newCase(ctx);
      expect((await upload(ctx, id, 'valid_id', uniquePdf())).status).toBe(201);
      const v = await viewOk(ctx, id);
      expect(group(v, 'valid_id')?.versions).toHaveLength(1);
    });

    itDb('AC-S5A-03 the approver gets 403 until the case is recommended, then reads it', async () => {
      const joel = await joelReferred(ctx);
      await upload(ctx, joel.id, 'valid_id', uniquePdf());
      await forbidden(joel.id, 'rina');
      const rec = await recommend(ctx, joel.id, recBody());
      expect([200, 201]).toContain(rec.status);
      expect((await view(ctx, joel.id, 'rina')).status).toBe(200);
    });

    itDb('AC-S5A-03 loan ops and the supervisor get 403 before Offer accepted, then read it', async () => {
      const id = await newCase(ctx);
      await forbidden(id, 'marco');
      await forbidden(id, 'ella');
      const acc = await call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens.paolo);
      expect([200, 201]).toContain(acc.status);
      expect((await view(ctx, id, 'marco')).status).toBe(200);
      expect((await view(ctx, id, 'ella')).status).toBe(200);
    });

    itDb('AC-S5A-03 Compliance and the demo operator get 403 on any case', async () => {
      const id = await newCase(ctx);
      await forbidden(id, 'diane');
      await forbidden(id, 'demo');
    });

    itDb('AC-S5A-03 an unknown case id gets 404', async () => {
      expect((await view(ctx, randomUUID())).status).toBe(404);
    });

    itDb('AC-S5A-03 the four document routes without a token answer 401', async () => {
      const id = await newCase(ctx);
      const vid = randomUUID();
      const calls = [
        call(ctx, 'get', `/applications/${id}/documents`),
        call(ctx, 'post', `/applications/${id}/documents`, undefined, { documentType: 'valid_id', fileName: 'a.pdf', contentBase64: uniquePdf().toString('base64') }),
        call(ctx, 'get', `/applications/${id}/documents/${vid}/content`),
        call(ctx, 'post', `/applications/${id}/documents/${vid}/review`, undefined, { decision: 'verified' }),
      ];
      for (const res of await Promise.all(calls)) {
        expect(res.status).toBe(401);
        expect(res.headers['content-type']).toMatch(PROBLEM);
      }
    });
  });
});
