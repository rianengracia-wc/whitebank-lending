import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { COLLECTIONS_REPORT_MIN_CASES, Money, RESTRICTED_DECLINE_CODE, TURNAROUND_STAGES } from '@whitebank/core';
import type { CollectionsPerformanceDto, CollectionsPerformanceFigures, DecisionMixReportDto, FunnelCounts, FunnelReportDto, ReportRange, TurnaroundFigures, TurnaroundReportDto, TurnaroundStage } from '@whitebank/core';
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
 * Only the collections performance report carries money (exact decimal strings); the others carry counts and durations.
 */
@Injectable()
export class ReportsService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  /** Validates the optional range (UTC days; `to` is inclusive) and returns the bounds as dates, with the day after `to` as the exclusive end. */
  private parseRange(r: ReportRange) {
    const errors: string[] = [];
    const from = r.from ? toDate(r.from) : null;
    const to = r.to ? toDate(r.to) : null;
    if (r.from && !from) errors.push('from must be a real date in the form YYYY-MM-DD');
    if (r.to && !to) errors.push('to must be a real date in the form YYYY-MM-DD');
    if (from && to && to < from) errors.push('to must not be before from');
    if (errors.length) throw new BadRequestException(errors.join('; '));
    const toExclusive = to ? new Date(to.getTime() + 86_400_000) : null;
    return { from, toExclusive, fromText: r.from || null, toText: r.to || null };
  }

  /** Returns SQL params [tenant, from, toExclusive] (UTC days) and the CTE of submitted applications in range. */
  private range(r: ReportRange) {
    const { from, toExclusive, fromText, toText } = this.parseRange(r);
    const sub = `sub AS (
      SELECT application_id, min(created_at) AS ts FROM case_history
      WHERE tenant_id = $1 AND to_status = 'Submitted' GROUP BY application_id
      HAVING ($2::timestamptz IS NULL OR min(created_at) >= $2) AND ($3::timestamptz IS NULL OR min(created_at) < $3))`;
    return { params: [TENANT_ID, from, toExclusive] as unknown[], sub, from: fromText, to: toText };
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

  /**
   * Collections performance over the cases created in the range, by bucket (LND-RPT-005, SIMULATED data, aggregates only).
   * shortcut: on-request aggregates over the S8a tables, no read model or index; add them when volume needs it.
   */
  async collectionsPerformance(r: ReportRange): Promise<CollectionsPerformanceDto> {
    const { from, toExclusive, fromText, toText } = this.parseRange(r);
    const rows: BucketRow[] = await this.ds.query(
      `WITH c AS (SELECT id, bucket, status, overdue_amount FROM collection_cases
                  WHERE tenant_id = $1 AND ($2::timestamptz IS NULL OR created_at >= $2) AND ($3::timestamptz IS NULL OR created_at < $3)),
       g AS (SELECT bucket, count(*)::int AS cases, (count(*) FILTER (WHERE status = 'cured'))::int AS cured,
               sum(overdue_amount)::text AS overdue, (COALESCE(sum(overdue_amount) FILTER (WHERE status = 'cured'), 0))::text AS recovered
             FROM c GROUP BY bucket),
       k AS (SELECT c.bucket, count(*)::int AS contacts,
               (count(*) FILTER (WHERE k.outcome IN ('reached', 'promise_to_pay', 'refused_to_pay')))::int AS reached
             FROM c JOIN collection_contacts k ON k.case_id = c.id GROUP BY c.bucket),
       p AS (SELECT c.bucket, count(*)::int AS promises, (count(*) FILTER (WHERE p.status = 'kept'))::int AS kept,
               (count(*) FILTER (WHERE p.status = 'broken'))::int AS broken, (count(*) FILTER (WHERE p.status = 'open'))::int AS open
             FROM c JOIN collection_promises p ON p.case_id = c.id GROUP BY c.bucket)
       SELECT g.bucket, g.cases, g.cured, g.overdue, g.recovered,
         COALESCE(k.contacts, 0) AS contacts, COALESCE(k.reached, 0) AS reached,
         COALESCE(p.promises, 0) AS promises, COALESCE(p.kept, 0) AS kept, COALESCE(p.broken, 0) AS broken, COALESCE(p.open, 0) AS open
       FROM g LEFT JOIN k USING (bucket) LEFT JOIN p USING (bucket)
       ORDER BY (regexp_match(g.bucket, '^\\d+'))[1]::int, g.bucket`,
      [TENANT_ID, from, toExclusive],
    );
    const out = rows.map((x) => ({ bucket: x.bucket, ...figures(x) }));
    const totals = figures(sumRows(rows));
    return { simulated: true, from: fromText, to: toText, lowVolume: totals.cases < COLLECTIONS_REPORT_MIN_CASES, rows: out, totals };
  }
}

type Counts = Omit<CollectionsPerformanceFigures, 'overdue' | 'recovered' | 'contactRate' | 'promiseKeptRate' | 'cureRate' | 'recoveryRate'>;
type BucketRow = Counts & { bucket: string; overdue: string; recovered: string };

/** A 4-digit ratio string, or null when the denominator is 0 (never a zero rate for "nobody to measure"). */
export const ratio = (num: number | string, den: number | string): string | null => (new Money(den).isZero() ? null : new Money(num).div(den).toFixed(4));

/** Sums bucket rows into totals: counts as integers, money exactly with decimal.js. */
export function sumRows(rows: Omit<BucketRow, 'bucket'>[]): Omit<BucketRow, 'bucket'> {
  const t = { cases: 0, cured: 0, contacts: 0, reached: 0, promises: 0, kept: 0, broken: 0, open: 0 };
  let overdue = new Money(0);
  let recovered = new Money(0);
  for (const x of rows) {
    for (const k of Object.keys(t) as (keyof typeof t)[]) t[k] += Number(x[k]);
    overdue = overdue.plus(x.overdue);
    recovered = recovered.plus(x.recovered);
  }
  return { ...t, overdue: overdue.toFixed(2), recovered: recovered.toFixed(2) };
}

function figures(x: Omit<BucketRow, 'bucket'>): CollectionsPerformanceFigures {
  return {
    cases: Number(x.cases), cured: Number(x.cured), contacts: Number(x.contacts), reached: Number(x.reached),
    promises: Number(x.promises), kept: Number(x.kept), broken: Number(x.broken), open: Number(x.open),
    overdue: new Money(x.overdue).toFixed(2), recovered: new Money(x.recovered).toFixed(2),
    contactRate: ratio(x.reached, x.contacts),
    promiseKeptRate: ratio(x.kept, Number(x.kept) + Number(x.broken)),
    cureRate: ratio(x.cured, x.cases),
    recoveryRate: ratio(x.recovered, x.overdue),
  };
}
