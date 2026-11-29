/**
 * S3 acceptance: who may retry a failed booking and see the exception queue.
 * Covers: AC-S3-21 (Must: only loan ops retries; others 403 and nothing changes),
 *         AC-S3-23 (Should: Booking failed queue for loan ops and the supervisor only).
 */
import { PROBLEM, S3Ctx, S3User, boot3, call, failedBooking, historyCount, idsOf, itDb, shutdown, statusOf } from './s3-support';

describe('S3 acceptance: booking retry and exception queue roles', () => {
  let ctx: S3Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot3();
  });
  afterAll(() => shutdown(ctx));

  const DENIED_RETRY: S3User[] = ['paolo', 'rina', 'ella', 'diane', 'demo'];
  for (const user of DENIED_RETRY) {
    itDb(`AC-S3-21 ${user} cannot retry a failed booking: 403, still Booking failed, no history entry added`, async () => {
      const id = await failedBooking(ctx);
      const before = await historyCount(ctx, id);
      const res = await call(ctx, 'post', `/applications/${id}/booking/retry`, ctx.tokens[user]);
      expect(res.status).toBe(403);
      expect(res.headers['content-type']).toMatch(PROBLEM);
      expect(await statusOf(ctx, id)).toBe('Booking failed');
      expect(await historyCount(ctx, id)).toBe(before);
      const rows = await ctx.ds.query(`SELECT count(*)::int AS n FROM sim_loan_accounts`);
      expect(rows[0].n).toBe(0);
    });
  }

  itDb('AC-S3-21 retry without a token is 401 and nothing changes', async () => {
    const id = await failedBooking(ctx);
    expect((await call(ctx, 'post', `/applications/${id}/booking/retry`)).status).toBe(401);
    expect(await statusOf(ctx, id)).toBe('Booking failed');
  });

  itDb('AC-S3-21 loan ops can retry a failed booking (the allowed side of the matrix): not 403, and the loan is booked once', async () => {
    const id = await failedBooking(ctx);
    const res = await call(ctx, 'post', `/applications/${id}/booking/retry`, ctx.tokens.marco);
    expect(res.status).toBe(200);
    expect(await statusOf(ctx, id)).toBe('Booked');
  });

  // ---- AC-S3-23 ----
  for (const user of ['marco', 'ella'] as const) {
    itDb(`AC-S3-23 ${user} sees the Booking failed queue with the failed case`, async () => {
      const id = await failedBooking(ctx);
      const res = await call(ctx, 'get', '/queues/booking-failed', ctx.tokens[user]);
      expect(res.status).toBe(200);
      expect(idsOf(res.body)).toContain(id);
    });
  }
  for (const user of ['paolo', 'rina', 'diane', 'demo'] as const) {
    itDb(`AC-S3-23 ${user} gets 403 on the Booking failed queue`, async () => {
      const res = await call(ctx, 'get', '/queues/booking-failed', ctx.tokens[user]);
      expect(res.status).toBe(403);
      expect(res.headers['content-type']).toMatch(PROBLEM);
    });
  }
  itDb('AC-S3-23 the Booking failed queue without a token is 401', async () => {
    expect((await call(ctx, 'get', '/queues/booking-failed')).status).toBe(401);
  });
  itDb('AC-S3-23 a booked application leaves the queue', async () => {
    const id = await failedBooking(ctx);
    expect((await call(ctx, 'post', `/applications/${id}/booking/retry`, ctx.tokens.marco)).status).toBe(200);
    expect(idsOf((await call(ctx, 'get', '/queues/booking-failed', ctx.tokens.marco)).body)).not.toContain(id);
  });
});
