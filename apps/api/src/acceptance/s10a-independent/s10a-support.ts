import { randomUUID } from 'node:crypto';
import { SEED_IDS, TENANT_ID, TEST_PERSONAS } from '@whitebank/base';
import { S3Ctx, boot3, call, newApplicant } from '../s3/s3-support';

export * from '../s3/s3-support';
export { boot3 };
export { approveCase } from '../f2/f2-support';

export type Who = 'paolo' | 'rina' | 'marco' | 'ella';
const USERS: Record<Who, { id: string; name: string }> = {
  paolo: { id: SEED_IDS.paolo, name: 'Paolo Tan' },
  rina: { id: SEED_IDS.rina, name: 'Rina Aquino' },
  marco: { id: SEED_IDS.marco, name: 'Marco Bautista' },
  ella: { id: SEED_IDS.ella, name: 'Ella Reyes' },
};

/** The related-party persona, looked up by name at run time (it is added by the implementation, not by this suite). */
export function relatedPartyPersona() {
  const p = (TEST_PERSONAS as unknown as Record<string, { customerId: string; name: string; dateOfBirth: string; monthlyIncome: string; employmentYears: number } | undefined>)['relatedParty'];
  if (!p) throw new Error('TEST_PERSONAS.relatedParty is missing');
  return p;
}

export const REPORTS = ['funnel', 'turnaround', 'decision-mix'] as const;
export const HOUR = 3_600_000;

/** Empties every case table (keeps the seed, users, applicants and the sim customers) so each test counts only its own data. */
export async function reset(ctx: S3Ctx): Promise<void> {
  await ctx.ds.query(
    `TRUNCATE compliance_escalations, approvals, recommendations, sim_disbursements, sim_schedule_rows, sim_loan_accounts, booking_requests, case_history, decision_records, check_results, application_consents, applications RESTART IDENTITY CASCADE`,
  );
  await ctx.ds.query(`DELETE FROM products WHERE code <> 'PL'`);
}

export const report = (ctx: S3Ctx, name: (typeof REPORTS)[number], query = '', user: 'ella' | 'paolo' | 'rina' | 'marco' | 'diane' | 'demo' = 'ella') =>
  call(ctx, 'get', `/reports/${name}${query}`, ctx.tokens[user]);

export interface Step {
  to: string;
  at: Date;
  /** The actor of the step; null is the system. */
  by?: Who | null;
}
export interface MkApp {
  steps: Step[];
  amount?: string;
  productId?: string;
  /** A stored decision record (omit for a case with none). */
  decision?: { outcome: 'auto_approve' | 'decline' | 'refer'; codes?: string[] };
  /** A recommendation on the case (needs a decision). Every recommendation on a referral overrides it (A31). */
  recommended?: boolean;
  /** A sanctions decline escalated to Compliance (writes a KO_SANCTIONS record and the escalation). */
  escalated?: boolean;
}

/** Inserts an application whose case history has exactly the given steps and timestamps (history is append-only, so it is written once, here). */
export async function mkApp(ctx: S3Ctx, o: MkApp): Promise<string> {
  const id = randomUUID();
  const status = o.steps[o.steps.length - 1].to;
  const amount = o.amount ?? '100000.00';
  await ctx.ds.query(
    `INSERT INTO applications (id, tenant_id, applicant_id, product_id, ruleset_version_id, amount, tenor_months, status, created_by, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,24,$7,$8,$9)`,
    [id, TENANT_ID, await newApplicant(ctx), o.productId ?? SEED_IDS.product, SEED_IDS.ruleSetV2, amount, status, SEED_IDS.paolo, o.steps[0].at],
  );
  const codes = o.escalated ? ['KO_SANCTIONS'] : (o.decision?.codes ?? []);
  let decisionId: string | null = null;
  if (o.decision || o.escalated) {
    const outcome = o.escalated ? 'decline' : o.decision!.outcome;
    const [row] = await ctx.ds.query(
      `INSERT INTO decision_records (tenant_id, application_id, ruleset_version, scorecard_version, inputs, rule_results, score, grade, band, factor_points, reason_codes, outcome)
       VALUES ($1,$2,'v2','v1',$3,'[]',NULL,NULL,NULL,'[]',$4,$5) RETURNING id`,
      [
        TENANT_ID,
        id,
        JSON.stringify({ customer: {}, application: { amount, tenorMonths: 24 } }),
        JSON.stringify(codes.map((code) => ({ code, staffText: `Fixture text for ${code}`, borrowerText: 'We are unable to approve this application based on our lending criteria.' }))),
        outcome,
      ],
    );
    decisionId = row.id;
  }
  if (o.recommended && decisionId) {
    await ctx.ds.query(
      `INSERT INTO recommendations (tenant_id, application_id, decision_record_id, decision, amount, tenor_months, reason_code, rationale, author_id)
       VALUES ($1,$2,$3,'counter_offer','120000.00',36,'OV_MITIGATING_FACTORS','Fixture rationale for the test',$4)`,
      [TENANT_ID, id, decisionId, SEED_IDS.paolo],
    );
  }
  if (o.escalated && decisionId) {
    await ctx.ds.query(
      `INSERT INTO compliance_escalations (tenant_id, application_id, decision_record_id, reason_code, detail) VALUES ($1,$2,$3,'KO_SANCTIONS',$4)`,
      [TENANT_ID, id, decisionId, JSON.stringify({ rule: 'sanctions' })],
    );
  }
  let from: string | null = null;
  for (const s of o.steps) {
    const u = s.by === undefined ? USERS.paolo : s.by === null ? null : USERS[s.by];
    await ctx.ds.query(
      `INSERT INTO case_history (tenant_id, application_id, actor_type, actor_id, actor_name, action, from_status, to_status, created_at)
       VALUES ($1,$2,$3,$4,$5,'fixture',$6,$7,$8)`,
      [TENANT_ID, id, u ? 'user' : 'system', u?.id ?? null, u?.name ?? 'System', from, s.to, s.at],
    );
    from = s.to;
  }
  return id;
}

/** A fixed Thursday noon in Manila: business time depends on the weekday, so the reports clock is pinned here (S9c, AC-HOL-18). */
export const NOW = new Date('2026-11-26T12:00:00+08:00');
export const ago = (ms: number) => new Date(NOW.getTime() - ms);
export const at = (iso: string) => new Date(iso);
