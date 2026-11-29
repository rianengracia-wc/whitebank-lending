import { ConsentsDto } from '@whitebank/core';
import {
  ALL_USERS, Ctx, PROBLEM, REASON, SIX_ACTIONS, TYPES, boot, call, caseAt, consentsOf, escalated, eventCount, f1Case, fieldsOf, grant, historyOf, itDb, one, revoke,
  shutdown, statusOf,
} from './s10b-support';

const body = (res: { body: unknown }) => res.body as ConsentsDto;

describe('S10b acceptance: consents view, grant, revoke and history', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    if (process.env.DATABASE_URL) ctx = await boot();
  });
  afterAll(() => shutdown(ctx));

  describe('viewing', () => {
    itDb('AC-S10B-03 the five consents of a fresh F1 case', async () => {
      const id = await f1Case(ctx);
      const res = await consentsOf(ctx, id);
      expect(res.status).toBe(200);
      expect(body(res).consents.map((c) => c.type)).toEqual([...TYPES]);
      for (const type of ['credit_check', 'data_processing', 'terms']) {
        const c = one(body(res), type);
        expect(c).toMatchObject({ status: 'active', termsVersion: 'v3.2', channel: 'staff', simulated: true });
        expect(c.text).toMatch(/SIMULATED SAMPLE TEXT/);
        expect(c.changedAt).toEqual(expect.any(String));
      }
      for (const type of ['marketing', 'data_sharing']) expect(one(body(res), type)).toMatchObject({ status: 'not_given', text: null, termsVersion: null, trail: [] });
      expect(TYPES.filter((t) => one(body(res), t).revocable)).toEqual(['credit_check', 'data_processing', 'marketing', 'data_sharing']);
      expect(one(body(res), 'credit_check').availableAction).toBe('revoke');
      expect(one(body(res), 'terms').availableAction).toBeNull();
      expect(one(body(res), 'marketing').availableAction).toBe('grant');
    });

    itDb('AC-S10B-05 no blocked actions when nothing is revoked, all six when credit check is revoked, none for marketing alone', async () => {
      const id = await f1Case(ctx);
      expect(body(await consentsOf(ctx, id))).toMatchObject({ blocks: [], blockedBy: [] });
      await grant(ctx, id, 'marketing');
      await revoke(ctx, id, 'marketing');
      expect(body(await consentsOf(ctx, id))).toMatchObject({ blocks: [], blockedBy: [] });
      await revoke(ctx, id, 'credit_check');
      expect(body(await consentsOf(ctx, id))).toMatchObject({ blocks: SIX_ACTIONS, blockedBy: ['credit_check'] });
    });

    itDb('AC-S10B-06 the F1 consent rows and the application consents are unchanged by grants and revokes', async () => {
      const id = await f1Case(ctx);
      const rows = () => ctx.ds.query(`SELECT * FROM application_consents WHERE application_id = $1 ORDER BY type`, [id]);
      const applicationConsents = async () => ((await call(ctx, 'get', `/applications/${id}`, ctx.tokens.paolo)).body as { consents: unknown[] }).consents;
      const before = [await rows(), await applicationConsents()];
      await grant(ctx, id, 'marketing');
      await revoke(ctx, id, 'credit_check');
      await grant(ctx, id, 'credit_check');
      expect([await rows(), await applicationConsents()]).toEqual(before);
      expect((before[1] as unknown[]).length).toBe(3);
    });

    itDb('AC-S10B-04 visibility follows the case: each role sees the consents it can open and gets 403 otherwise', async () => {
      const auto = await caseAt(ctx, 'Auto-approved');
      expect((await consentsOf(ctx, auto, 'paolo')).status).toBe(200);
      for (const u of ['rina', 'marco', 'ella', 'diane', 'demo'] as const) expect((await consentsOf(ctx, auto, u)).status).toBe(403);
      const accepted = await caseAt(ctx, 'Offer accepted');
      for (const u of ['marco', 'ella'] as const) expect((await consentsOf(ctx, accepted, u)).status).toBe(200);
      expect((await consentsOf(ctx, accepted, 'rina')).status).toBe(403);
      const recommended = await caseAt(ctx, 'Recommended');
      expect((await consentsOf(ctx, recommended, 'rina')).status).toBe(200);
      expect((await consentsOf(ctx, recommended, 'marco')).status).toBe(403);
      const sanctions = await escalated(ctx);
      expect((await consentsOf(ctx, sanctions, 'diane')).status).toBe(200);
      expect((await consentsOf(ctx, sanctions, 'demo')).status).toBe(403);
    });

    itDb('AC-S10B-04 an unknown or malformed id is 404 and a missing token is 401', async () => {
      expect((await consentsOf(ctx, '00000000-0000-4000-8000-000000000099')).status).toBe(404);
      expect((await consentsOf(ctx, 'not-an-id')).status).toBe(404);
      expect((await call(ctx, 'get', `/applications/${await caseAt(ctx, 'Auto-approved')}/consents`)).status).toBe(401);
    });
  });

  describe('granting and re-granting', () => {
    itDb('AC-S10B-07 a loan officer grants an optional consent; status, offer and decision record are unchanged', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      const app = async () => (await call(ctx, 'get', `/applications/${id}`, ctx.tokens.paolo)).body as { status: string; offer: unknown };
      const decisions = async () => (await ctx.ds.query(`SELECT count(*)::int AS n FROM decision_records WHERE application_id = $1`, [id]))[0].n;
      const [appBefore, decisionsBefore] = [await app(), await decisions()];
      const res = await grant(ctx, id, 'marketing');
      expect(res.status).toBe(200);
      const m = one(body(res), 'marketing');
      expect(m).toMatchObject({ status: 'active', termsVersion: 'v3.2', channel: 'staff', availableAction: 'revoke' });
      expect(m.trail).toHaveLength(1);
      expect(m.trail[0]).toMatchObject({ action: 'granted', actorName: 'Paolo Tan', reason: null });
      expect([await app(), await decisions()]).toEqual([appBefore, decisionsBefore]);
    });

    itDb('AC-S10B-08 a revoked consent is granted again and its trail shows all three events', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      await revoke(ctx, id, 'data_processing');
      const res = await grant(ctx, id, 'data_processing');
      expect(res.status).toBe(200);
      const c = one(body(res), 'data_processing');
      expect(c.status).toBe('active');
      expect(c.trail.map((t) => t.action)).toEqual(['granted', 'revoked', 'granted']);
      expect(c.trail[1].reason).toBe(REASON);
    });

    itDb('AC-S10B-09 an active consent and terms cannot be granted; nothing is stored', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      const before = await eventCount(ctx, id);
      for (const type of ['credit_check', 'terms']) {
        const res = await grant(ctx, id, type);
        expect(res.status).toBe(409);
        expect(res.headers['content-type']).toMatch(PROBLEM);
      }
      await grant(ctx, id, 'marketing');
      expect((await grant(ctx, id, 'marketing')).status).toBe(409);
      expect(await eventCount(ctx, id)).toBe(before + 1);
    });

    itDb('AC-S10B-09 an unknown type or case is 404', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      expect((await grant(ctx, id, 'cookies')).status).toBe(404);
      expect((await grant(ctx, '00000000-0000-4000-8000-000000000099', 'marketing')).status).toBe(404);
      expect(await eventCount(ctx, id)).toBe(0);
    });

    itDb('AC-S10B-10 only a loan officer can grant', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      for (const u of ALL_USERS.filter((x) => x !== 'paolo')) {
        expect((await grant(ctx, id, 'marketing', u)).status).toBe(403);
      }
      expect((await call(ctx, 'post', `/applications/${id}/consents/marketing/grant`)).status).toBe(401);
      expect(await eventCount(ctx, id)).toBe(0);
    });

    itDb('AC-S10B-10 a case under Compliance review is read-only', async () => {
      const id = await escalated(ctx);
      const res = await grant(ctx, id, 'marketing');
      expect(res.status).toBe(409);
      expect(JSON.stringify(res.body)).toMatch(/Compliance review/);
      expect(await eventCount(ctx, id)).toBe(0);
    });
  });

  describe('revoking', () => {
    itDb('AC-S10B-11 each revocable type is revoked with who, when and why; status, offer and decision are unchanged', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      await grant(ctx, id, 'marketing');
      await grant(ctx, id, 'data_sharing');
      const app = async () => (await call(ctx, 'get', `/applications/${id}`, ctx.tokens.paolo)).body;
      const before = await app();
      for (const type of ['credit_check', 'data_processing', 'marketing', 'data_sharing']) {
        const res = await revoke(ctx, id, type, { reason: `  ${REASON}  ` });
        expect(res.status).toBe(200);
        const c = one(body(res), type);
        expect(c.status).toBe('revoked');
        expect(c.availableAction).toBe('grant');
        const last = c.trail[c.trail.length - 1];
        expect(last).toMatchObject({ action: 'revoked', actorName: 'Paolo Tan', reason: REASON });
        expect(Date.parse(last.at)).not.toBeNaN();
      }
      expect(one(body(await consentsOf(ctx, id)), 'terms').status).toBe('active');
      expect(await app()).toEqual(before);
    });

    itDb('AC-S10B-12 a missing, blank, short or over-long reason is 422 naming "reason", and nothing is stored', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      for (const b of [{}, { reason: '' }, { reason: '    ' }, { reason: 'ab' }, { reason: 'x'.repeat(501) }]) {
        const res = await revoke(ctx, id, 'credit_check', b);
        expect(res.status).toBe(422);
        expect(fieldsOf(res.body)).toEqual(['reason']);
      }
      expect(await eventCount(ctx, id)).toBe(0);
    });

    itDb('AC-S10B-12 an unknown type or case is 404', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      expect((await revoke(ctx, id, 'cookies')).status).toBe(404);
      expect((await revoke(ctx, '00000000-0000-4000-8000-000000000099', 'credit_check')).status).toBe(404);
      expect(await eventCount(ctx, id)).toBe(0);
    });

    itDb('AC-S10B-13 only a loan officer can revoke', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      for (const u of ALL_USERS.filter((x) => x !== 'paolo')) {
        expect((await revoke(ctx, id, 'credit_check', { reason: REASON }, u)).status).toBe(403);
      }
      expect((await call(ctx, 'post', `/applications/${id}/consents/credit_check/revoke`, undefined, { reason: REASON })).status).toBe(401);
      expect(await eventCount(ctx, id)).toBe(0);
    });

    itDb('AC-S10B-14 terms cannot be revoked', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      const res = await revoke(ctx, id, 'terms');
      expect(res.status).toBe(409);
      expect(JSON.stringify(res.body)).toMatch(/terms/i);
      expect(await eventCount(ctx, id)).toBe(0);
    });

    itDb('AC-S10B-14 a second revocation keeps the first; a consent never given cannot be revoked', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      await revoke(ctx, id, 'credit_check', { reason: 'first reason given' });
      const again = await revoke(ctx, id, 'credit_check', { reason: 'second reason given' });
      expect(again.status).toBe(409);
      const trail = one(body(await consentsOf(ctx, id)), 'credit_check').trail;
      expect(trail.filter((t) => t.action === 'revoked')).toHaveLength(1);
      expect(trail[trail.length - 1].reason).toBe('first reason given');
      expect((await revoke(ctx, id, 'marketing')).status).toBe(409);
    });

    itDb('AC-S10B-14 a case under Compliance review is read-only', async () => {
      const id = await escalated(ctx);
      const res = await revoke(ctx, id, 'credit_check');
      expect(res.status).toBe(409);
      expect(JSON.stringify(res.body)).toMatch(/Compliance review/);
      expect(await eventCount(ctx, id)).toBe(0);
    });
  });

  describe('history and the event record', () => {
    itDb('AC-S10B-15 a revocation appends one entry with the status unchanged and a note', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      const before = (await historyOf(ctx, id)).length;
      await revoke(ctx, id, 'data_processing');
      const h = await historyOf(ctx, id);
      expect(h).toHaveLength(before + 1);
      const last = h[h.length - 1];
      expect(last).toMatchObject({ actorName: 'Paolo Tan', actorType: 'user', action: 'revoke_consent', fromStatus: 'Auto-approved', toStatus: 'Auto-approved' });
      expect(last.note).toEqual({ type: 'data_processing', termsVersion: 'v3.2', reason: REASON });
      expect(await statusOf(ctx, id)).toBe('Auto-approved');
    });

    itDb('AC-S10B-15 a grant and a re-grant append one entry each, the second noting the re-grant', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      const before = (await historyOf(ctx, id)).length;
      await grant(ctx, id, 'marketing');
      await revoke(ctx, id, 'data_processing');
      await grant(ctx, id, 'data_processing');
      const added = (await historyOf(ctx, id)).slice(before);
      expect(added.map((e) => e.action)).toEqual(['grant_consent', 'revoke_consent', 'grant_consent']);
      expect(added[0].note).toEqual({ type: 'marketing', termsVersion: 'v3.2', regrant: false });
      expect(added[2].note).toEqual({ type: 'data_processing', termsVersion: 'v3.2', regrant: true });
      for (const e of added) expect([e.fromStatus, e.toStatus]).toEqual(['Auto-approved', 'Auto-approved']);
    });

    itDb('AC-S10B-15 a refused request leaves no history entry and no event', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      const [h, e] = [(await historyOf(ctx, id)).length, await eventCount(ctx, id)];
      await revoke(ctx, id, 'terms');
      await revoke(ctx, id, 'credit_check', {});
      await revoke(ctx, id, 'credit_check', { reason: REASON }, 'rina');
      await grant(ctx, id, 'credit_check');
      expect([(await historyOf(ctx, id)).length, await eventCount(ctx, id)]).toEqual([h, e]);
    });

    itDb('AC-S10B-16 the database refuses to change or remove a consent event, and the trail keeps its order', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      await revoke(ctx, id, 'credit_check');
      await grant(ctx, id, 'credit_check');
      await expect(ctx.ds.query(`UPDATE consent_events SET reason = 'x' WHERE application_id = $1`, [id])).rejects.toThrow(/append-only/);
      await expect(ctx.ds.query(`DELETE FROM consent_events WHERE application_id = $1`, [id])).rejects.toThrow(/append-only/);
      const trail = one(body(await consentsOf(ctx, id)), 'credit_check').trail;
      expect(trail.map((t) => t.action)).toEqual(['granted', 'revoked', 'granted']);
      expect(trail.map((t) => Date.parse(t.at))).toEqual([...trail.map((t) => Date.parse(t.at))].sort((a, b) => a - b));
      expect(await eventCount(ctx, id)).toBe(2);
    });

    itDb('AC-S10B-17 two simultaneous revocations produce one revocation and one history entry', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      const before = (await historyOf(ctx, id)).length;
      const statuses = (await Promise.all([revoke(ctx, id, 'credit_check'), revoke(ctx, id, 'credit_check')])).map((r) => r.status).sort();
      expect(statuses).toEqual([200, 409]);
      expect(await eventCount(ctx, id)).toBe(1);
      expect((await historyOf(ctx, id)).length).toBe(before + 1);
    });

    itDb('AC-S10B-17 two simultaneous grants produce one grant and one history entry', async () => {
      const id = await caseAt(ctx, 'Auto-approved');
      const before = (await historyOf(ctx, id)).length;
      const statuses = (await Promise.all([grant(ctx, id, 'marketing'), grant(ctx, id, 'marketing')])).map((r) => r.status).sort();
      expect(statuses).toEqual([200, 409]);
      expect(await eventCount(ctx, id)).toBe(1);
      expect((await historyOf(ctx, id)).length).toBe(before + 1);
    });
  });
});
