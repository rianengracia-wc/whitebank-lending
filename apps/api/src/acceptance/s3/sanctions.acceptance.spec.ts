/**
 * F6 Ramon Cruz: the sanctions knockout, the escalation to Compliance, the read-only case and what each role may see.
 * Covers AC-S3-16, 17, 18, 19 and 20 through the real decision path (the test-engineer's role matrices are in
 * compliance-roles.acceptance.spec.ts; these tests decide the case for real instead of using a fixture).
 */
import { SEED_IDS } from '@whitebank/base';
import type { ApplicationDto, ComplianceRowDto, DecisionDto, HistoryEntryDto } from '@whitebank/core';
import { resetSwitches, setSwitch } from '../../test-utils';
import { S3Ctx, boot3, call, created, historyCount, itDb, personaApplicant, shutdown, idsOf } from './s3-support';

const FORBIDDEN = /KO_SANCTIONS|sanction|screening|watchlist/i;

describe('S3 F6 Ramon Cruz sanctions decline', () => {
  let ctx: S3Ctx;
  let ramon: ApplicationDto;

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) return;
    ctx = await boot3();
    ramon = await created(ctx, SEED_IDS.ramonApplicant, { amount: '50000.00', tenorMonths: 12 });
  });
  afterAll(() => shutdown(ctx));
  beforeEach(async () => {
    if (ctx) await resetSwitches(ctx.app);
  });

  const decisionAs = async (user: 'paolo' | 'diane', id = ramon.id) => (await call(ctx, 'get', `/applications/${id}/decision`, ctx.tokens[user])).body as DecisionDto;

  itDb('AC-S3-16 Ramon (PHP 50,000) is declined by the sanctions knockout before any score', async () => {
    expect(ramon.status).toBe('Declined');
    const d = await decisionAs('diane');
    expect(d).toMatchObject({ outcome: 'decline', score: null, grade: null, band: null, simulated: true });
    expect(d.reasonCodes.map((r) => r.code)).toEqual(['KO_SANCTIONS']);
    expect(d.ruleResults.find((r) => r.rule === 'sanctions')?.passed).toBe(false);
  });

  itDb('AC-S3-16 the sanctions knockout wins over a bureau outage', async () => {
    await setSwitch(ctx.app, 'bureau', 'outage');
    const other = await created(ctx, await personaApplicant(ctx, 'sanctionsHit'));
    expect(other.status).toBe('Declined');
    expect((await decisionAs('diane', other.id)).reasonCodes.map((r) => r.code)).toEqual(['KO_SANCTIONS']);
  });

  itDb('AC-S3-18 the declined case is escalated to Compliance at once, and other declines are not', async () => {
    const queue = (await call(ctx, 'get', '/queues/compliance', ctx.tokens.diane)).body as ComplianceRowDto[];
    expect(idsOf(queue)).toContain(ramon.id);
    const history = (await call(ctx, 'get', `/applications/${ramon.id}/history`, ctx.tokens.diane)).body as HistoryEntryDto[];
    expect(history.some((h) => h.action === 'Escalated to Compliance' && h.actorType === 'system')).toBe(true);
    for (const persona of ['age19', 'existingDefault', 'dti50'] as const) {
      const declined = await created(ctx, await personaApplicant(ctx, persona));
      expect(declined.status).toBe('Declined');
      const after = (await call(ctx, 'get', '/queues/compliance', ctx.tokens.diane)).body as ComplianceRowDto[];
      expect(idsOf(after)).not.toContain(declined.id);
    }
  });

  itDb('AC-S3-18 the case is flagged read-only and no role can act on it', async () => {
    const read = (await call(ctx, 'get', `/applications/${ramon.id}`, ctx.tokens.paolo)).body as ApplicationDto;
    expect(read).toMatchObject({ status: 'Declined', readOnly: true });
    const before = await historyCount(ctx, ramon.id);
    const attempts: [string, 'paolo' | 'rina' | 'marco' | 'ella', unknown?, Record<string, string>?][] = [
      [`/applications/${ramon.id}/recommendation`, 'paolo', { decision: 'approve', reasonCode: 'OV_OTHER', rationale: 'A rationale long enough' }],
      [`/applications/${ramon.id}/accept-offer`, 'paolo'],
      [`/applications/${ramon.id}/approval`, 'rina'],
      [`/applications/${ramon.id}/decline`, 'rina', { reasonCode: 'OV_OTHER', rationale: 'A rationale long enough' }],
      [`/applications/${ramon.id}/booking`, 'marco'],
      [`/applications/${ramon.id}/booking/approve`, 'ella', undefined, { 'Idempotency-Key': 'k-ramon' }],
      [`/applications/${ramon.id}/booking/retry`, 'marco'],
    ];
    for (const [path, user, body, headers] of attempts) {
      const res = await call(ctx, 'post', path, ctx.tokens[user], body, headers);
      expect([403, 409]).toContain(res.status);
    }
    expect(await historyCount(ctx, ramon.id)).toBe(before);
    expect(((await call(ctx, 'get', `/applications/${ramon.id}`, ctx.tokens.paolo)).body as ApplicationDto).status).toBe('Declined');
  });

  itDb('AC-S3-17 the borrower-safe text is generic', async () => {
    const d = await decisionAs('paolo');
    expect(d.reasonCodes[0].borrowerText).toBe('We are unable to approve this application based on our lending criteria.');
    expect(d.reasonCodes[0].borrowerText).not.toMatch(/sanction|screening|watchlist|score|KO_SANCTIONS/i);
  });

  itDb('AC-S3-19 a loan officer reads the case, decision, replay and history without sanctions wording; Compliance reads the detail', async () => {
    const paths = [`/applications/${ramon.id}`, `/applications/${ramon.id}/decision`, `/applications/${ramon.id}/history`];
    for (const p of paths) {
      const res = await call(ctx, 'get', p, ctx.tokens.paolo);
      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body)).not.toMatch(FORBIDDEN);
    }
    const replay = await call(ctx, 'post', `/applications/${ramon.id}/decision/replay`, ctx.tokens.paolo);
    expect(replay.status).toBe(200);
    expect(JSON.stringify(replay.body)).not.toMatch(FORBIDDEN);
    expect(replay.body.matchesStored).toBe(true);
    const full = JSON.stringify(await decisionAs('diane'));
    expect(full).toMatch(/KO_SANCTIONS/);
  });

  itDb('AC-S3-20 the stored decision record is complete and replays to the same outcome (as Compliance)', async () => {
    const replay = await call(ctx, 'post', `/applications/${ramon.id}/decision/replay`, ctx.tokens.diane);
    expect(replay.status).toBe(200);
    expect(replay.body).toMatchObject({ outcome: 'decline', matchesStored: true, simulated: true });
    expect(replay.body.ruleSetVersion).toEqual(expect.any(String));
    expect(replay.body.scorecardVersion).toEqual(expect.any(String));
  });
});
