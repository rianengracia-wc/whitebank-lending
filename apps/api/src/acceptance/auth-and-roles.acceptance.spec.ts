import { randomUUID } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { DEMO_PASSWORD, SEED_USERS, testing } from '@whitebank/base';
import request from 'supertest';
import { TEST_JWT_SECRET } from '../test-utils';
import { Ctx, OK, PROBLEM, acceptedMaria, boot, call, countApplications, historyCount, itDb, newApplicant, shutdown, statusOf, applicationBody } from './support';

describe('F1 acceptance: access and login', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  const login = (username: string, password: string) => request(ctx.app.getHttpServer()).post('/auth/login').send({ username, password });

  // ---- AC-F1-01 ----
  describe.each(SEED_USERS)('AC-F1-01 $username', (u) => {
    itDb(`AC-F1-01 ${u.role} signs in and receives only their own role`, async () => {
      const res = await login(u.username, DEMO_PASSWORD);
      expect(OK).toContain(res.status);
      expect(typeof res.body.token).toBe('string');
      expect(res.body.user).toMatchObject({ username: u.username, role: u.role });
      expect(JSON.stringify(res.body)).not.toMatch(/password|hash|\$2[aby]\$/i);
      const me = await call(ctx, 'get', '/auth/me', res.body.token);
      expect(me.status).toBe(200);
      expect(me.body).toMatchObject({ id: u.id, role: u.role });
    });
  });

  itDb('AC-F1-01 a wrong password is refused with 401 and no token', async () => {
    const res = await login('paolo', 'not-the-password');
    expect(res.status).toBe(401);
    expect(res.headers['content-type']).toMatch(PROBLEM);
    expect(res.body.token).toBeUndefined();
  });

  itDb('AC-F1-01 an unknown user gets the same 401 as a wrong password', async () => {
    const wrong = await login('paolo', 'not-the-password');
    const unknown = await login('nobody', DEMO_PASSWORD);
    expect(unknown.status).toBe(401);
    expect(unknown.body.detail).toBe(wrong.body.detail);
  });

  itDb('AC-F1-01 sign-in with a missing password is rejected as invalid input', async () => {
    const res = await request(ctx.app.getHttpServer()).post('/auth/login').send({ username: 'paolo' });
    expect(res.status).toBe(422);
  });

  // ---- AC-F1-02 ----
  const id = randomUUID();
  const closedRoutes: [string, string][] = [
    ['get', '/auth/me'],
    ['get', '/applicants'],
    ['get', '/products'],
    ['get', '/applications'],
    ['post', '/applications'],
    ['get', `/applications/${id}`],
    ['get', `/applications/${id}/history`],
    ['get', `/applications/${id}/decision`],
    ['post', `/applications/${id}/decision/replay`],
    ['post', `/applications/${id}/accept-offer`],
    ['post', `/applications/${id}/booking`],
    ['post', `/applications/${id}/booking/approve`],
    ['get', `/applications/${id}/loan`],
  ];

  describe.each(closedRoutes)('AC-F1-02 %s %s', (method, path) => {
    itDb('AC-F1-02 a missing token is refused with 401', async () => {
      const res = await call(ctx, method as 'get' | 'post', path);
      expect(res.status).toBe(401);
      expect(res.headers['content-type']).toMatch(PROBLEM);
    });
    itDb('AC-F1-02 a malformed token is refused with 401', async () => {
      expect((await call(ctx, method as 'get' | 'post', path, 'not.a.jwt')).status).toBe(401);
    });
    itDb('AC-F1-02 a tampered token is refused with 401', async () => {
      const t = ctx.tokens.paolo;
      const tampered = t.slice(0, -4) + (t.endsWith('AAAA') ? 'BBBB' : 'AAAA');
      expect((await call(ctx, method as 'get' | 'post', path, tampered)).status).toBe(401);
    });
    itDb('AC-F1-02 an expired token is refused with 401', async () => {
      const expired = new JwtService({ secret: TEST_JWT_SECRET }).sign({ sub: SEED_USERS[0].id, username: 'paolo', role: 'loan_officer' }, { expiresIn: -60 });
      expect((await call(ctx, method as 'get' | 'post', path, expired)).status).toBe(401);
    });
  });

  itDb('AC-F1-02 a token signed with another secret is refused with 401', async () => {
    const forged = new JwtService({ secret: 'some-other-secret-of-16-plus' }).sign({ sub: SEED_USERS[0].id, username: 'paolo', role: 'loan_officer' });
    expect((await call(ctx, 'get', '/applications', forged)).status).toBe(401);
  });

  itDb('AC-F1-02 only the health probe and sign-in are open', async () => {
    expect((await call(ctx, 'get', '/health')).status).toBe(200);
    const res = await login('paolo', 'wrong');
    expect(res.status).toBe(401); // refused for the password, not for a missing token
    expect((await login('paolo', DEMO_PASSWORD)).status).not.toBe(403);
  });

  // ---- AC-F1-03 ----
  itDb('AC-F1-03 a loan officer cannot prepare or approve a booking and nothing changes', async () => {
    const appId = await acceptedMaria(ctx);
    const before = await historyCount(ctx, appId);
    const prep = await call(ctx, 'post', `/applications/${appId}/booking`, ctx.tokens.paolo);
    const appr = await call(ctx, 'post', `/applications/${appId}/booking/approve`, ctx.tokens.paolo, undefined, { 'Idempotency-Key': `k-${randomUUID()}` });
    expect([prep.status, appr.status]).toEqual([403, 403]);
    expect(prep.headers['content-type']).toMatch(PROBLEM);
    expect(await statusOf(ctx, appId)).toBe('Offer accepted');
    expect(await historyCount(ctx, appId)).toBe(before);
  });

  itDb('AC-F1-03 an approver cannot prepare or approve a booking and nothing changes', async () => {
    const appId = await acceptedMaria(ctx);
    const before = await historyCount(ctx, appId);
    const prep = await call(ctx, 'post', `/applications/${appId}/booking`, ctx.tokens.rina);
    const appr = await call(ctx, 'post', `/applications/${appId}/booking/approve`, ctx.tokens.rina, undefined, { 'Idempotency-Key': `k-${randomUUID()}` });
    expect([prep.status, appr.status]).toEqual([403, 403]);
    expect(await statusOf(ctx, appId)).toBe('Offer accepted');
    expect(await historyCount(ctx, appId)).toBe(before);
  });

  itDb('AC-F1-03 loan ops cannot approve a booking or accept an offer and nothing changes', async () => {
    const accepted = await acceptedMaria(ctx);
    const prepared = await testing.createApplicationInStatus(ctx.ds, { status: 'Pending booking approval', applicantId: await newApplicant(ctx) });
    const toAccept = await testing.createApplicationInStatus(ctx.ds, { status: 'Auto-approved', applicantId: await newApplicant(ctx) });
    const appr = await call(ctx, 'post', `/applications/${prepared}/booking/approve`, ctx.tokens.marco, undefined, { 'Idempotency-Key': `k-${randomUUID()}` });
    const acc = await call(ctx, 'post', `/applications/${toAccept}/accept-offer`, ctx.tokens.marco);
    expect([appr.status, acc.status]).toEqual([403, 403]);
    expect(await statusOf(ctx, prepared)).toBe('Pending booking approval');
    expect(await statusOf(ctx, toAccept)).toBe('Auto-approved');
    expect(await statusOf(ctx, accepted)).toBe('Offer accepted');
  });

  itDb('AC-F1-03 an approver and the supervisor cannot accept an offer', async () => {
    const toAccept = await testing.createApplicationInStatus(ctx.ds, { status: 'Auto-approved', applicantId: await newApplicant(ctx) });
    for (const user of ['rina', 'ella'] as const) {
      expect((await call(ctx, 'post', `/applications/${toAccept}/accept-offer`, ctx.tokens[user])).status).toBe(403);
    }
    expect(await statusOf(ctx, toAccept)).toBe('Auto-approved');
  });

  itDb('AC-F1-03 the success path: the permitted role is not refused', async () => {
    const appId = await acceptedMaria(ctx); // loan officer created and accepted
    expect(OK).toContain((await call(ctx, 'post', `/applications/${appId}/booking`, ctx.tokens.marco)).status);
  });

  // ---- AC-F1-08 (Should, cheap with the role guard) ----
  itDb('AC-F1-08 only a loan officer can create an application', async () => {
    const applicantId = await newApplicant(ctx);
    for (const user of ['rina', 'marco', 'ella'] as const) {
      const res = await call(ctx, 'post', '/applications', ctx.tokens[user], applicationBody(applicantId));
      expect(res.status).toBe(403);
    }
    expect(await countApplications(ctx, applicantId)).toBe(0);
  });
});
