import { Ctx, OK, PROBLEM, acceptedMaria, boot, call, countRows, historyCount, itDb, prepare, shutdown, statusOf } from '../support';

describe('S15a acceptance: loan ops prepares a booking, the supervisor does not', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  itDb('AC-S15A-11 the supervisor cannot prepare a booking: 403 problem+json, nothing changes', async () => {
    const id = await acceptedMaria(ctx);
    const before = await historyCount(ctx, id);
    const res = await prepare(ctx, id, 'ella');
    expect(res.status).toBe(403);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(await statusOf(ctx, id)).toBe('Offer accepted');
    expect(await countRows(ctx, 'booking_requests', id)).toBe(0);
    expect(await historyCount(ctx, id)).toBe(before);
  });

  itDb('AC-S15A-11 without a token the prepare is 401, and loan ops prepares the same application', async () => {
    const id = await acceptedMaria(ctx);
    expect((await call(ctx, 'post', `/applications/${id}/booking`)).status).toBe(401);
    expect(OK).toContain((await prepare(ctx, id, 'marco')).status);
    expect(await statusOf(ctx, id)).toBe('Pending booking approval');
  });
});
