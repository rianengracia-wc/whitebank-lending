/**
 * S3 acceptance: the Compliance and demo operator roles.
 * Covers: AC-S3-21 (the new roles sign in; GET /auth/me returns the role),
 *         AC-S3-18 (Compliance and the demo operator get 403 on every action route; no role can act on an
 *                   escalated case, which is read-only),
 *         AC-S3-19 (Compliance lists and opens only escalated cases; other roles cannot read the compliance
 *                   detail or queue and see no sanctions wording; the demo operator sees no case).
 */
import request from 'supertest';
import { DEMO_PASSWORD, SEED_USERS } from '@whitebank/base';
import { PROBLEM, S3Ctx, applicationBody, applicationCount, boot3, call, escalated, failedBooking, fixture, historyCount, idsOf, itDb, newApplicant, recBody, shutdown, statusOf } from './s3-support';

describe('S3 acceptance: Compliance and demo operator', () => {
  let ctx: S3Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot3();
  });
  afterAll(() => shutdown(ctx));

  // ---- sign-in ----
  for (const [username, role] of [['diane', 'compliance'], ['demo', 'demo_operator']] as const) {
    itDb(`AC-S3-21 ${username} signs in with a token and the role ${role}, and GET /auth/me returns it`, async () => {
      const res = await request(ctx.app.getHttpServer()).post('/auth/login').send({ username, password: DEMO_PASSWORD });
      expect([200, 201]).toContain(res.status);
      expect(typeof res.body.token).toBe('string');
      expect(res.body.user).toMatchObject({ username, role });
      expect(SEED_USERS.find((u) => u.username === username)?.role).toBe(role);
      const me = await call(ctx, 'get', '/auth/me', res.body.token);
      expect(me.status).toBe(200);
      expect(me.body).toMatchObject({ role });
    });
  }

  // ---- AC-S3-18: no action routes for either role ----
  for (const user of ['diane', 'demo'] as const) {
    itDb(`AC-S3-18 ${user} gets 403 on every action route and nothing changes`, async () => {
      const referred = await fixture(ctx, 'Referred');
      const recommended = await fixture(ctx, 'Recommended');
      const auto = await fixture(ctx, 'Auto-approved');
      const accepted = await fixture(ctx, 'Offer accepted');
      const pending = await fixture(ctx, 'Pending booking approval');
      const failed = await failedBooking(ctx);
      const tracked = [referred, recommended, auto, accepted, pending, failed];
      const statuses = await Promise.all(tracked.map((id) => statusOf(ctx, id)));
      const histories = await Promise.all(tracked.map((id) => historyCount(ctx, id)));
      const apps = await applicationCount(ctx);
      const t = ctx.tokens[user];
      const calls = [
        call(ctx, 'post', '/applications', t, applicationBody(await newApplicant(ctx))),
        call(ctx, 'post', `/applications/${auto}/accept-offer`, t),
        call(ctx, 'post', `/applications/${referred}/recommendation`, t, recBody()),
        call(ctx, 'post', `/applications/${recommended}/approval`, t, {}),
        call(ctx, 'post', `/applications/${recommended}/decline`, t, { reasonCode: 'OV_OTHER', rationale: 'A long enough rationale' }),
        call(ctx, 'post', `/applications/${accepted}/booking`, t),
        call(ctx, 'post', `/applications/${pending}/booking/approve`, t, undefined, { 'Idempotency-Key': 'k-roles' }),
        call(ctx, 'post', `/applications/${failed}/booking/retry`, t),
      ];
      for (const res of await Promise.all(calls)) {
        expect(res.status).toBe(403);
        expect(res.headers['content-type']).toMatch(PROBLEM);
      }
      expect(await Promise.all(tracked.map((id) => statusOf(ctx, id)))).toEqual(statuses);
      expect(await Promise.all(tracked.map((id) => historyCount(ctx, id)))).toEqual(histories);
      expect(await applicationCount(ctx)).toBe(apps);
    });
  }

  itDb('AC-S3-18 an escalated case is read-only: it shows Declined with the read-only flag', async () => {
    const id = await escalated(ctx);
    const res = await call(ctx, 'get', `/applications/${id}`, ctx.tokens.paolo);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'Declined', readOnly: true });
  });

  itDb('AC-S3-18 no role can recommend, approve, decline, accept or book an escalated case (409 or 403) and nothing changes', async () => {
    const id = await escalated(ctx);
    const before = await historyCount(ctx, id);
    const t = ctx.tokens;
    const calls = [
      call(ctx, 'post', `/applications/${id}/recommendation`, t.paolo, recBody()),
      call(ctx, 'post', `/applications/${id}/accept-offer`, t.paolo),
      call(ctx, 'post', `/applications/${id}/approval`, t.rina, {}),
      call(ctx, 'post', `/applications/${id}/decline`, t.rina, { reasonCode: 'OV_OTHER', rationale: 'A long enough rationale' }),
      call(ctx, 'post', `/applications/${id}/booking`, t.marco),
      call(ctx, 'post', `/applications/${id}/booking`, t.ella),
      call(ctx, 'post', `/applications/${id}/booking/approve`, t.ella, undefined, { 'Idempotency-Key': 'k-esc' }),
      call(ctx, 'post', `/applications/${id}/booking/retry`, t.marco),
    ];
    for (const res of await Promise.all(calls)) expect([403, 409]).toContain(res.status);
    expect(await statusOf(ctx, id)).toBe('Declined');
    expect(await historyCount(ctx, id)).toBe(before);
    expect(await ctx.ds.query(`SELECT count(*)::int AS n FROM recommendations WHERE application_id = $1`, [id])).toEqual([{ n: 0 }]);
    expect(await ctx.ds.query(`SELECT count(*)::int AS n FROM booking_requests WHERE application_id = $1`, [id])).toEqual([{ n: 0 }]);
  });

  // ---- AC-S3-19 ----
  itDb('AC-S3-19 Compliance lists only the escalated case and gets 403 opening any other case', async () => {
    const esc = await escalated(ctx);
    const referred = await fixture(ctx, 'Referred');
    const auto = await fixture(ctx, 'Auto-approved');
    const list = await call(ctx, 'get', '/applications', ctx.tokens.diane);
    expect(list.status).toBe(200);
    const ids = idsOf(list.body);
    expect(ids).toContain(esc);
    expect(ids).not.toContain(referred);
    expect(ids).not.toContain(auto);
    expect((await call(ctx, 'get', `/applications/${esc}`, ctx.tokens.diane)).status).toBe(200);
    for (const other of [referred, auto]) {
      const res = await call(ctx, 'get', `/applications/${other}`, ctx.tokens.diane);
      expect(res.status).toBe(403);
      expect(res.headers['content-type']).toMatch(PROBLEM);
    }
  });

  itDb('AC-S3-19 Compliance opens the Compliance queue and the detail (KO_SANCTIONS, labelled simulated); a non-escalated case is 403', async () => {
    const esc = await escalated(ctx);
    const q = await call(ctx, 'get', '/queues/compliance', ctx.tokens.diane);
    expect(q.status).toBe(200);
    expect(idsOf(q.body)).toContain(esc);
    const d = await call(ctx, 'get', `/applications/${esc}/compliance`, ctx.tokens.diane);
    expect(d.status).toBe(200);
    expect(JSON.stringify(d.body)).toContain('KO_SANCTIONS');
    expect(JSON.stringify(d.body).toLowerCase()).toContain('simulated');
    const other = await fixture(ctx, 'Referred');
    expect((await call(ctx, 'get', `/applications/${other}/compliance`, ctx.tokens.diane)).status).toBe(403);
  });

  for (const user of ['paolo', 'rina', 'marco', 'ella', 'demo'] as const) {
    itDb(`AC-S3-19 ${user} gets 403 on the Compliance queue and the compliance detail`, async () => {
      const esc = await escalated(ctx);
      expect((await call(ctx, 'get', '/queues/compliance', ctx.tokens[user])).status).toBe(403);
      const d = await call(ctx, 'get', `/applications/${esc}/compliance`, ctx.tokens[user]);
      expect(d.status).toBe(403);
      expect(JSON.stringify(d.body)).not.toContain('KO_SANCTIONS');
    });
  }
  for (const path of ['/queues/compliance', '/applications/00000000-0000-4000-8000-000000000001/compliance']) {
    itDb(`AC-S3-19 ${path} without a token is 401`, async () => {
      expect((await call(ctx, 'get', path)).status).toBe(401);
    });
  }

  itDb('AC-S3-19 a loan officer sees Declined and no sanctions wording or code in the case, decision or history', async () => {
    const esc = await escalated(ctx);
    for (const path of [`/applications/${esc}`, `/applications/${esc}/decision`, `/applications/${esc}/history`]) {
      const res = await call(ctx, 'get', path, ctx.tokens.paolo);
      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body)).not.toMatch(/KO_SANCTIONS|sanction/i);
    }
  });

  itDb('AC-S3-19 the demo operator gets 403 listing or opening applications and on every queue', async () => {
    const id = await fixture(ctx, 'Referred');
    const esc = await escalated(ctx);
    const paths = ['/applications', `/applications/${id}`, `/applications/${esc}`, `/applications/${id}/history`, `/applications/${id}/decision`,
      '/queues/referral', '/queues/approval', '/queues/booking-failed', '/queues/compliance'];
    for (const path of paths) {
      const res = await call(ctx, 'get', path, ctx.tokens.demo);
      expect([path, res.status]).toEqual([path, 403]);
    }
  });
});
