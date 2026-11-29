/**
 * S3 acceptance: acting in the wrong state.
 * Covers: AC-S3-27 (Should: 409 with a readable message for recommend on a non-referred case,
 *         approve a Declined case, accept an offer before approval).
 */
import { PROBLEM, S3Ctx, boot3, call, fixture, historyCount, itDb, recBody, shutdown, statusOf } from './s3-support';

describe('S3 acceptance: wrong-state refusals', () => {
  let ctx: S3Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot3();
  });
  afterAll(() => shutdown(ctx));

  /** Readable: a sentence, and no stack trace, file path, class or SQL names. */
  const expectReadable409 = (res: { status: number; headers: Record<string, string>; body: { detail?: string } }) => {
    expect(res.status).toBe(409);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    const detail = res.body.detail ?? '';
    expect(detail.length).toBeGreaterThan(10);
    expect(JSON.stringify(res.body)).not.toMatch(/\bat\s+\S+\s*\(|\.ts\b|\.js\b|node_modules|Exception|QueryFailed|TypeORM|typeorm|SELECT |undefined|\[object/);
  };

  itDb('AC-S3-27 recommending a case that is not Referred is 409 with a readable message and nothing changes', async () => {
    for (const status of ['Auto-approved', 'Recommended', 'Approved', 'Declined'] as const) {
      const id = await fixture(ctx, status);
      const before = await historyCount(ctx, id);
      expectReadable409(await call(ctx, 'post', `/applications/${id}/recommendation`, ctx.tokens.paolo, recBody()));
      expect(await statusOf(ctx, id)).toBe(status);
      expect(await historyCount(ctx, id)).toBe(before);
    }
  });

  itDb('AC-S3-27 approving a Declined case is 409 with a readable message and the case stays Declined', async () => {
    const id = await fixture(ctx, 'Declined');
    const before = await historyCount(ctx, id);
    expectReadable409(await call(ctx, 'post', `/applications/${id}/approval`, ctx.tokens.rina, {}));
    expect(await statusOf(ctx, id)).toBe('Declined');
    expect(await historyCount(ctx, id)).toBe(before);
  });

  itDb('AC-S3-27 accepting an offer before approval (Referred, Recommended) is 409 with a readable message', async () => {
    for (const status of ['Referred', 'Recommended'] as const) {
      const id = await fixture(ctx, status);
      const before = await historyCount(ctx, id);
      expectReadable409(await call(ctx, 'post', `/applications/${id}/accept-offer`, ctx.tokens.paolo));
      expect(await statusOf(ctx, id)).toBe(status);
      expect(await historyCount(ctx, id)).toBe(before);
    }
  });

  itDb('AC-S3-27 the wrong-state call is refused without a token as 401, not 409', async () => {
    const id = await fixture(ctx, 'Referred');
    expect((await call(ctx, 'post', `/applications/${id}/accept-offer`)).status).toBe(401);
  });
});
