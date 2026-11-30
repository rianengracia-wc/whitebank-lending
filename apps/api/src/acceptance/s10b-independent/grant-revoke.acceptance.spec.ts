import { randomUUID } from 'node:crypto';
import type { ApplicationDto } from '@whitebank/core';
import {
  NOT_OFFICER, NO_REASON, S3Ctx, REASON, boot3, call, consentOf, created, escalated, eventCount, fieldsOf, grant, historyCount, historyOf,
  itDb, newApplicant, ok, revoke, shutdown, statusOf, text,
} from './s10b-support';

describe('S10b independent acceptance: grant, revoke, history, events', () => {
  let ctx: S3Ctx;
  beforeAll(async () => { ctx = await boot3(); }, 60_000);
  afterAll(() => shutdown(ctx));

  const fresh = async () => created(ctx, await newApplicant(ctx));
  const decisionOf = async (id: string) => (await call(ctx, 'get', `/applications/${id}/decision`, ctx.tokens.paolo)).body;
  const caseOf = async (id: string) => (await call(ctx, 'get', `/applications/${id}`, ctx.tokens.paolo)).body as ApplicationDto;

  itDb('AC-S10B-07 a loan officer grants an optional consent; status, offer and decision are unchanged', async () => {
    for (const type of ['marketing', 'data_sharing']) {
      const app = await fresh();
      const before = await caseOf(app.id);
      const decisionBefore = await decisionOf(app.id);
      const res = await grant(ctx, app.id, type);
      expect(ok(res.status)).toBe(true);
      const c = await consentOf(ctx, app.id, type);
      expect(c).toMatchObject({ status: 'active', termsVersion: 'v3.2', channel: 'staff' });
      expect(c.text).toEqual(expect.any(String));
      expect(c.changedAt).toEqual(expect.any(String));
      expect(c.trail).toHaveLength(1);
      expect(c.trail[0]).toMatchObject({ action: 'granted', actorName: 'Paolo Tan', termsVersion: 'v3.2', channel: 'staff' });
      const after = await caseOf(app.id);
      expect(after.status).toBe(before.status);
      expect(after.offer).toEqual(before.offer);
      expect(await decisionOf(app.id)).toEqual(decisionBefore);
    }
  });

  itDb('AC-S10B-08 a revoked consent is granted again; the trail shows the first grant, the revoke and the new grant', async () => {
    const app = await fresh();
    await grant(ctx, app.id, 'marketing');
    await grant(ctx, app.id, 'data_sharing');
    for (const type of ['credit_check', 'data_processing', 'marketing', 'data_sharing']) {
      expect(ok((await revoke(ctx, app.id, type)).status)).toBe(true);
      expect((await consentOf(ctx, app.id, type)).status).toBe('revoked');
      expect(ok((await grant(ctx, app.id, type)).status)).toBe(true);
      const c = await consentOf(ctx, app.id, type);
      expect(c.status).toBe('active');
      expect(c.termsVersion).toBe('v3.2');
      expect(c.trail.map((e) => e.action)).toEqual(['granted', 'revoked', 'granted']);
      expect(c.trail[1].reason).toBe(REASON);
    }
  });

  itDb('AC-S10B-09 granting an active consent or terms is 409, an unknown type or case is 404, nothing is stored', async () => {
    const app = await fresh();
    const hist = await historyCount(ctx, app.id);
    for (const type of ['credit_check', 'data_processing', 'terms']) {
      const res = await grant(ctx, app.id, type);
      expect([type, res.status]).toEqual([type, 409]);
    }
    await grant(ctx, app.id, 'marketing');
    const events = await eventCount(ctx, app.id);
    const histAfterGrant = await historyCount(ctx, app.id);
    expect((await grant(ctx, app.id, 'marketing')).status).toBe(409); // already active
    expect((await grant(ctx, app.id, 'bogus')).status).toBe(404);
    expect((await grant(ctx, randomUUID(), 'marketing')).status).toBe(404);
    expect(await eventCount(ctx, app.id)).toBe(events);
    expect(await historyCount(ctx, app.id)).toBe(histAfterGrant);
    expect(histAfterGrant).toBe(hist + 1);
    expect(events).toBe(1);
  });

  itDb('AC-S10B-10 only a loan officer can grant; a case under Compliance review refuses with 409', async () => {
    const app = await fresh();
    const hist = await historyCount(ctx, app.id);
    for (const u of NOT_OFFICER) {
      const res = await grant(ctx, app.id, 'marketing', u);
      expect([u, res.status]).toEqual([u, 403]);
    }
    expect((await call(ctx, 'post', `/applications/${app.id}/consents/marketing/grant`)).status).toBe(401);
    expect(await eventCount(ctx, app.id)).toBe(0);
    expect(await historyCount(ctx, app.id)).toBe(hist);
    expect((await consentOf(ctx, app.id, 'marketing')).status).toBe('not_given');

    const esc = await escalated(ctx);
    const escHist = await historyCount(ctx, esc);
    const res = await grant(ctx, esc, 'marketing');
    expect(res.status).toBe(409);
    expect(text(res.body)).toMatch(/compliance review/i);
    expect(await eventCount(ctx, esc)).toBe(0);
    expect(await historyCount(ctx, esc)).toBe(escHist);
  });

  itDb('AC-S10B-11 a loan officer revokes with a reason; nothing else about the case changes', async () => {
    const app = await fresh();
    const before = await caseOf(app.id);
    const decisionBefore = await decisionOf(app.id);
    expect(ok((await revoke(ctx, app.id, 'data_processing', REASON)).status)).toBe(true);
    const dp = await consentOf(ctx, app.id, 'data_processing');
    expect(dp.status).toBe('revoked');
    expect(dp.availableAction).toBe('grant');
    expect(dp.trail.at(-1)).toMatchObject({ action: 'revoked', actorName: 'Paolo Tan', reason: REASON });
    expect(dp.trail.at(-1)!.at).toEqual(expect.any(String));
    expect((await consentOf(ctx, app.id, 'credit_check')).status).toBe('active');
    expect((await consentOf(ctx, app.id, 'terms')).status).toBe('active');
    const after = await caseOf(app.id);
    expect(after.status).toBe(before.status);
    expect(after.offer).toEqual(before.offer);
    expect(await decisionOf(app.id)).toEqual(decisionBefore);
    // reason boundaries: 3 and 500 characters pass
    await grant(ctx, app.id, 'marketing');
    await grant(ctx, app.id, 'data_sharing');
    expect(ok((await revoke(ctx, app.id, 'marketing', 'abc')).status)).toBe(true);
    expect(ok((await revoke(ctx, app.id, 'data_sharing', 'x'.repeat(500))).status)).toBe(true);
  });

  itDb('AC-S10B-12 a missing, blank, too short or over-long reason is 422 on "reason"; unknown type or case is 404', async () => {
    const app = await fresh();
    const hist = await historyCount(ctx, app.id);
    for (const reason of [NO_REASON, '', '   ', 'ab', '  ab  ', 'x'.repeat(501)]) {
      const res = await revoke(ctx, app.id, 'data_processing', reason);
      expect([String(reason).length, res.status]).toEqual([String(reason).length, 422]);
      expect(fieldsOf(res.body)).toContain('reason');
    }
    expect(await eventCount(ctx, app.id)).toBe(0);
    expect(await historyCount(ctx, app.id)).toBe(hist);
    expect((await consentOf(ctx, app.id, 'data_processing')).status).toBe('active');
    expect((await revoke(ctx, app.id, 'bogus')).status).toBe(404);
    expect((await revoke(ctx, randomUUID(), 'data_processing')).status).toBe(404);
    expect(await eventCount(ctx, app.id)).toBe(0);
  });

  itDb('AC-S10B-13 only a loan officer can revoke; other roles get 403 and nothing changes', async () => {
    const app = await fresh();
    const hist = await historyCount(ctx, app.id);
    for (const u of NOT_OFFICER) {
      const res = await revoke(ctx, app.id, 'data_processing', REASON, u);
      expect([u, res.status]).toEqual([u, 403]);
    }
    expect((await call(ctx, 'post', `/applications/${app.id}/consents/data_processing/revoke`, undefined, { reason: REASON })).status).toBe(401);
    expect(await eventCount(ctx, app.id)).toBe(0);
    expect(await historyCount(ctx, app.id)).toBe(hist);
    expect((await consentOf(ctx, app.id, 'data_processing')).status).toBe('active');
  });

  itDb('AC-S10B-14 terms, a second revoke, a never-given consent and a Compliance review case are refused with 409', async () => {
    const app = await fresh();
    const terms = await revoke(ctx, app.id, 'terms');
    expect(terms.status).toBe(409);
    expect(text(terms.body)).toMatch(/terms/i);
    expect((await consentOf(ctx, app.id, 'terms')).status).toBe('active');

    expect(ok((await revoke(ctx, app.id, 'data_processing', 'first reason here')).status)).toBe(true);
    const first = await consentOf(ctx, app.id, 'data_processing');
    const hist = await historyCount(ctx, app.id);
    expect((await revoke(ctx, app.id, 'data_processing', 'second reason here')).status).toBe(409);
    expect((await revoke(ctx, app.id, 'marketing')).status).toBe(409); // never given
    expect(await consentOf(ctx, app.id, 'data_processing')).toEqual(first);
    expect((await consentOf(ctx, app.id, 'marketing')).status).toBe('not_given');
    expect(await historyCount(ctx, app.id)).toBe(hist);

    const esc = await escalated(ctx);
    const escHist = await historyCount(ctx, esc);
    const res = await revoke(ctx, esc, 'credit_check');
    expect(res.status).toBe(409);
    expect(text(res.body)).toMatch(/compliance review/i);
    expect(await eventCount(ctx, esc)).toBe(0);
    expect(await historyCount(ctx, esc)).toBe(escHist);
  });

  itDb('AC-S10B-15 each grant, re-grant and revoke appends one history entry; refused requests append none', async () => {
    const app = await fresh();
    const base = await historyOf(ctx, app.id);
    const status = await statusOf(ctx, app.id);

    expect(ok((await revoke(ctx, app.id, 'data_processing', REASON)).status)).toBe(true);
    let h = await historyOf(ctx, app.id);
    expect(h).toHaveLength(base.length + 1);
    expect(h.at(-1)).toMatchObject({ actorName: 'Paolo Tan', actorType: 'user', action: 'revoke_consent', fromStatus: status, toStatus: status });
    const note = text(h.at(-1)!.note);
    expect(note).toContain('data_processing');
    expect(note).toContain('v3.2');
    expect(note).toContain(REASON);

    expect(ok((await grant(ctx, app.id, 'marketing')).status)).toBe(true);
    expect(ok((await grant(ctx, app.id, 'data_processing')).status)).toBe(true);
    h = await historyOf(ctx, app.id);
    expect(h).toHaveLength(base.length + 3);
    const [g1, g2] = h.slice(-2);
    expect(g1).toMatchObject({ action: 'grant_consent', fromStatus: status, toStatus: status });
    expect(g2).toMatchObject({ action: 'grant_consent', fromStatus: status, toStatus: status });
    expect(text(g1.note)).toContain('marketing');
    expect(text(g1.note)).not.toMatch(/re-?grant"?:\s*true/i);
    expect(text(g2.note)).toContain('data_processing');
    expect(text(g2.note)).toMatch(/re-?grant/i);
    expect(text(g2.note)).not.toMatch(/re-?grant"?:\s*false/i);
    expect(await statusOf(ctx, app.id)).toBe(status);

    // refused requests append nothing
    const count = await historyCount(ctx, app.id);
    await revoke(ctx, app.id, 'terms');
    await revoke(ctx, app.id, 'marketing', 'ab');
    await revoke(ctx, app.id, 'credit_check', NO_REASON);
    await grant(ctx, app.id, 'credit_check');
    await grant(ctx, app.id, 'data_sharing', 'rina');
    await revoke(ctx, app.id, 'data_sharing');
    expect(await historyCount(ctx, app.id)).toBe(count);

    // history stays append-only
    await expect(ctx.ds.query(`UPDATE case_history SET action = 'x' WHERE application_id = $1`, [app.id])).rejects.toThrow();
    await expect(ctx.ds.query(`DELETE FROM case_history WHERE application_id = $1`, [app.id])).rejects.toThrow();
  });

  itDb('AC-S10B-16 consent events are append-only in the database and keep their order', async () => {
    const app = await fresh();
    await grant(ctx, app.id, 'marketing');
    await revoke(ctx, app.id, 'marketing', 'first withdrawal');
    await grant(ctx, app.id, 'marketing');
    const c = await consentOf(ctx, app.id, 'marketing');
    expect(c.trail.map((e) => e.action)).toEqual(['granted', 'revoked', 'granted']);
    const times = c.trail.map((e) => Date.parse(e.at));
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(c.status).toBe('active');
    const rows = await ctx.ds.query(`SELECT * FROM consent_events WHERE application_id = $1 ORDER BY created_at, id`, [app.id]);
    expect(rows).toHaveLength(3);
    await expect(ctx.ds.query(`UPDATE consent_events SET reason = 'tampered' WHERE application_id = $1`, [app.id])).rejects.toThrow();
    await expect(ctx.ds.query(`DELETE FROM consent_events WHERE application_id = $1`, [app.id])).rejects.toThrow();
    expect(await ctx.ds.query(`SELECT * FROM consent_events WHERE application_id = $1 ORDER BY created_at, id`, [app.id])).toEqual(rows);
  });

  itDb('AC-S10B-17 simultaneous revocations, and simultaneous grants, produce exactly one', async () => {
    const app = await fresh();
    const h0 = await historyCount(ctx, app.id);
    const rev = await Promise.all([revoke(ctx, app.id, 'data_processing'), revoke(ctx, app.id, 'data_processing')]);
    expect(rev.filter((r) => ok(r.status))).toHaveLength(1);
    expect(rev.filter((r) => r.status === 409)).toHaveLength(1);
    expect(await eventCount(ctx, app.id)).toBe(1);
    expect(await historyCount(ctx, app.id)).toBe(h0 + 1);

    const gr = await Promise.all([grant(ctx, app.id, 'marketing'), grant(ctx, app.id, 'marketing')]);
    expect(gr.filter((r) => ok(r.status))).toHaveLength(1);
    expect(gr.filter((r) => r.status === 409)).toHaveLength(1);
    expect(await eventCount(ctx, app.id)).toBe(2);
    expect(await historyCount(ctx, app.id)).toBe(h0 + 2);
  });
});
