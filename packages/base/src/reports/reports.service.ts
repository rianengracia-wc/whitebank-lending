import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { RESTRICTED_DECLINE_CODE, TURNAROUND_STAGES } from '@whitebank/core';
import type { DecisionMixReportDto, FunnelCounts, FunnelReportDto, ReportRange, TurnaroundFigures, TurnaroundReportDto, TurnaroundStage } from '@whitebank/core';
import { TENANT_ID } from '../seed-data';

type Fig = { count: number; medianSeconds: number | null; maxSeconds: number | null };
const SLA_TARGET_SECONDS = 86400; // one business day as 24 hours (A35)
const RESTRICTED_STAFF_TEXT = 'Declined and escalated to Compliance; details are restricted';

const STAGES: Record<TurnaroundStage, { label: string; start: string[]; end: string[] }> = {
  referral: { label: 'Referred to Recommended', start: ['Referred'], end: ['Recommended'] },
  decision: { label: 'Recommended to decision', start: ['Recommended'], end: ['Approved', 'Declined', 'Escalated'] },
  booking: { label: 'Offer accepted to Booked', start: ['Offer accepted'], end: ['Booked'] },
};

const toDate = (s: string): Date | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : d;
};

/**
 * Reports are computed on request with SQL aggregates over case history and decision records.
 * shortcut: no read model, cache or index on case_history(to_status, created_at); add them when volume needs it.
 * No money value appears in any report.
 */
@Injectable()
export class ReportsService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  /** Validates the optional range; returns SQL params [tenant, from, toExclusive] (UTC days) and the CTE of submitted applications in range. */
  private range(r: ReportRange) {
    const errors: string[] = [];
    const from = r.from ? toDate(r.from) : null;
    const to = r.to ? toDate(r.to) : null;
    if (r.from && !from) errors.push('from must be a real date in the form YYYY-MM-DD');
    if (r.to && !to) errors.push('to must be a real date in the form YYYY-MM-DD');
    if (from && to && to < from) errors.push('to must not be before from');
    if (errors.length) throw new BadRequestException(errors.join('; '));
    const toExclusive = to ? new Date(to.getTime() + 86_400_000) : null;
    const sub = `sub AS (
      SELECT application_id, min(created_at) AS ts FROM case_history
      WHERE tenant_id = $1 AND to_status = 'Submitted' GROUP BY application_id
      HAVING ($2::timestamptz IS NULL OR min(created_at) >= $2) AND ($3::timestamptz IS NULL OR min(created_at) < $3))`;
    return { params: [TENANT_ID, from, toExclusive] as unknown[], sub, from: r.from || null, to: r.to || null };
  }

  async funnel(r: ReportRange): Promise<FunnelReportDto> {
    const q = this.range(r);
    const rows: (FunnelReportDto["rows"][number])[] = await this.ds.query(
      `WITH ${q.sub}
       SELECT p.code AS "productCode", p.name AS "productName",
         count(DISTINCT s.application_id)::int AS submitted,
         (count(DISTINCT h.application_id) FILTER (WHERE h.to_status = 'Referred'))::int AS referred,
         (count(DISTINCT h.application_id) FILTER (WHERE h.to_status IN ('Auto-approved','Approved')))::int AS approved,
         (count(DISTINCT h.application_id) FILTER (WHERE h.to_status = 'Declined'))::int AS declined,
         (count(DISTINCT h.application_id) FILTER (WHERE h.to_status = 'Booked'))::int AS booked
       FROM sub s
       JOIN applications a ON a.id = s.application_id
       JOIN products p ON p.id = a.product_id
       LEFT JOIN case_history h ON h.application_id = s.application_id AND h.tenant_id = $1
       GROUP BY p.code, p.name ORDER BY p.code`,
      q.params,
    );
    const totals: FunnelCounts = { submitted: 0, referred: 0, approved: 0, declined: 0, booked: 0 };
    for (const row of rows) for (const k of Object.keys(totals) as (keyof FunnelCounts)[]) totals[k] += row[k];
    return { from: q.from, to: q.to, rows, totals };
  }

  async turnaround(r: ReportRange): Promise<TurnaroundReportDto> {
    const q = this.range(r);
    const stages: TurnaroundReportDto['stages'] = [];
    for (const stage of TURNAROUND_STAGES) {
      const def = STAGES[stage];
      const pairs = `${q.sub},
        st AS (SELECT application_id, min(created_at) AS ts FROM case_history
               WHERE tenant_id = $1 AND to_status = ANY($4) GROUP BY application_id),
        en AS (SELECT DISTINCT ON (application_id) application_id, created_at AS ts, actor_name FROM case_history
               WHERE tenant_id = $1 AND to_status = ANY($5) ORDER BY application_id, created_at, id),
        pr AS (SELECT en.actor_name, extract(epoch FROM en.ts - st.ts) AS d FROM sub
               JOIN st USING (application_id) JOIN en USING (application_id) WHERE en.ts >= st.ts)`;
      const p = [...q.params, def.start, def.end];
      const figs: (Fig & { overall: boolean; userName: string })[] = await this.ds.query(
        `WITH ${pairs}
         SELECT (GROUPING(actor_name) = 1) AS overall, actor_name AS "userName", count(*)::int AS count,
           round(percentile_cont(0.5) WITHIN GROUP (ORDER BY d))::int AS "medianSeconds", round(max(d))::int AS "maxSeconds"
         FROM pr GROUP BY GROUPING SETS ((), (actor_name)) ORDER BY actor_name`,
        p,
      );
      const clean = (f: Fig): TurnaroundFigures => ({ count: f.count, medianSeconds: f.medianSeconds ?? 0, maxSeconds: f.maxSeconds ?? 0 });
      const overall = figs.find((f) => f.overall) ?? { count: 0, medianSeconds: 0, maxSeconds: 0 };
      const out: TurnaroundReportDto['stages'][number] = {
        stage,
        label: def.label,
        ...clean(overall),
        byUser: figs.filter((f) => !f.overall).map((f) => ({ userName: f.userName, ...clean(f) })),
      };
      if (stage === 'referral') {
        const [s] = await this.ds.query(
          `WITH ${pairs}
           SELECT (SELECT count(*) FROM pr)::int AS ended,
                  (SELECT count(*) FROM pr WHERE d <= ${SLA_TARGET_SECONDS})::int AS "withinTarget",
                  (SELECT count(*) FROM sub JOIN st USING (application_id)
                    WHERE NOT EXISTS (SELECT 1 FROM en WHERE en.application_id = sub.application_id)
                      AND extract(epoch FROM now() - st.ts) > ${SLA_TARGET_SECONDS})::int AS "openPastTarget"`,
          p,
        );
        out.sla = { targetSeconds: SLA_TARGET_SECONDS, ...s };
      }
      stages.push(out);
    }
    return { from: q.from, to: q.to, stages };
  }

  async decisionMix(r: ReportRange): Promise<DecisionMixReportDto> {
    const q = this.range(r);
    // One record per application is the norm; with several, the latest decides.
    const latest = `${q.sub},
      latest AS (SELECT DISTINCT ON (d.application_id) d.application_id, d.outcome, d.reason_codes,
                   EXISTS (SELECT 1 FROM compliance_escalations e WHERE e.application_id = d.application_id) AS esc
                 FROM decision_records d JOIN sub USING (application_id) WHERE d.tenant_id = $1
                 ORDER BY d.application_id, d.created_at DESC, d.id DESC)`;
    const outcomes: { outcome: string; n: number }[] = await this.ds.query(`WITH ${latest} SELECT outcome, count(*)::int AS n FROM latest GROUP BY outcome`, q.params);
    const n = (o: string) => outcomes.find((x) => x.outcome === o)?.n ?? 0;
    const codes: DecisionMixReportDto["reasonCodes"] = await this.ds.query(
      `WITH ${latest}
       SELECT code, min(text) AS "staffText", count(*)::int AS count FROM (
         SELECT rc->>'code' AS code, rc->>'staffText' AS text FROM latest, jsonb_array_elements(reason_codes) rc
           WHERE outcome IN ('decline','refer') AND NOT esc
         UNION ALL SELECT $4::text, $5::text FROM latest WHERE esc) x
       GROUP BY code ORDER BY count(*) DESC, code`,
      [...q.params, RESTRICTED_DECLINE_CODE, RESTRICTED_STAFF_TEXT],
    );
    const [o] = await this.ds.query(
      `WITH ${q.sub} SELECT count(DISTINCT r.application_id)::int AS n FROM recommendations r JOIN sub USING (application_id)
       WHERE r.tenant_id = $1 AND r.reason_code IS NOT NULL`,
      q.params,
    );
    return { from: q.from, to: q.to, outcomes: { autoApproved: n('auto_approve'), declined: n('decline'), referred: n('refer') }, overridden: o.n, reasonCodes: codes };
  }
}
