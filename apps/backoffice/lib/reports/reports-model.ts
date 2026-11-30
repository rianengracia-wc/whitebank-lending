import { formatPeso, RESTRICTED_DECLINE_CODE } from '@whitebank/core/shared';
import type { CollectionsPerformanceDto, CollectionsPerformanceFigures, DecisionMixReportDto, FunnelCounts, FunnelReportDto, TurnaroundReportDto } from '@whitebank/core/shared';

/** What the Reports screen says and decides, as pure functions (screens.md section 1). Counts are integers; the collections rates are shown as whole percents. */

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function validDate(s: string): boolean {
  const m = DATE.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

export type RangeResult = { query: string; error?: undefined } | { error: string; query?: undefined };

/** The query string for the two date inputs; empty means all time. An error comes back before any API call. ISO dates compare as text. */
export function buildRange(from: string, to: string): RangeResult {
  const f = from.trim();
  const t = to.trim();
  if (f !== '' && !validDate(f)) return { error: 'From is not a valid date. Use the date picker or YYYY-MM-DD.' };
  if (t !== '' && !validDate(t)) return { error: 'To is not a valid date. Use the date picker or YYYY-MM-DD.' };
  if (f !== '' && t !== '' && t < f) return { error: 'To is before From. Pick an end date on or after the start date.' };
  const parts = [f && `from=${f}`, t && `to=${t}`].filter(Boolean);
  return { query: parts.length ? `?${parts.join('&')}` : '' };
}

/** What the tables below cover, from the applied query string ("Showing all time", "Showing 2026-11-01 to 2026-11-30"). ISO dates, so no locale formatting. */
export function periodText(range: string): string {
  const p = new URLSearchParams(range);
  const from = p.get('from');
  const to = p.get('to');
  if (!from && !to) return 'Showing all time';
  if (from && to) return `Showing ${from} to ${to}`;
  return from ? `Showing from ${from}` : `Showing up to ${to}`;
}

/** Quick periods for the two date inputs, in UTC days as the API reads them. */
export function presetRange(kind: 'last7' | 'month', today: Date): { from: string; to: string } {
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const to = iso(today);
  if (kind === 'month') return { from: `${to.slice(0, 8)}01`, to };
  return { from: iso(new Date(today.getTime() - 6 * 86_400_000)), to };
}

export const FUNNEL_NOTE = 'A case counts in every stage it reached, so the columns can add up to more than Submitted (for example, referred and then approved).';
export const TURNAROUND_NOTE = 'Time between two steps in the case history; 0 s means both happened in the same second.';
export const MIX_NOTE = 'Overridden: cases where an officer recommended on a referral. Referred and Declined here are the automated outcomes.';

/** Whole seconds as "45 s", "12 min" or "1 h 20 min". */
export function durationText(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return `${s} s`;
  const minutes = Math.floor(s / 60);
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest === 0 ? `${Math.floor(minutes / 60)} h` : `${Math.floor(minutes / 60)} h ${rest} min`;
}

/** The business-time line under the turnaround table (D9): what the figures are and which calendar was used. */
export const businessTimeNote = (t: Pick<TurnaroundReportDto, 'calendarVersion'>): string =>
  `Business time: weekends and holidays are not counted (calendar v${t.calendarVersion}). Simulated calendar.`;

/** The referral SLA target in words: whole business days read "1 business day" (the target is business time, LND-PLT-005), anything else as a duration. */
export function targetText(seconds: number): string {
  const days = seconds / 86400;
  return Number.isInteger(days) && days >= 1 ? `${days} business ${days === 1 ? 'day' : 'days'}` : durationText(seconds);
}

/** "8 of 10 referrals within 1 day, 2 open past target"; with none finished yet, "1 referral open past the 1 day target". */
export function slaSentence(sla: { targetSeconds: number; withinTarget: number; ended: number; openPastTarget: number }): string {
  if (sla.ended === 0) {
    const open = sla.openPastTarget;
    return open === 0 ? 'No referrals finished yet' : `${open} ${open === 1 ? 'referral' : 'referrals'} open past the ${targetText(sla.targetSeconds)} target`;
  }
  return `${sla.withinTarget} of ${sla.ended} ${sla.ended === 1 ? 'referral' : 'referrals'} within ${targetText(sla.targetSeconds)}, ${sla.openPastTarget} open past target`;
}

export const FUNNEL_COLUMNS: { key: keyof FunnelCounts; label: string }[] = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'referred', label: 'Referred' },
  { key: 'approved', label: 'Approved' },
  { key: 'declined', label: 'Declined' },
  { key: 'booked', label: 'Booked' },
];

export interface FunnelRowView {
  name: string;
  figures: { label: string; value: string }[];
}

function funnelRow(name: string, c: FunnelCounts): FunnelRowView {
  return { name, figures: FUNNEL_COLUMNS.map((col) => ({ label: col.label, value: String(c[col.key]) })) };
}

/** Product rows, then a Totals row last when there is more than one product (with one it would repeat the row). */
export function funnelRows(r: FunnelReportDto): FunnelRowView[] {
  const rows = r.rows.map((p) => funnelRow(p.productName, p));
  return rows.length > 1 ? [...rows, funnelRow('Totals', r.totals)] : rows;
}

export const funnelIsEmpty = (r: FunnelReportDto): boolean => r.totals.submitted === 0 && r.rows.length === 0;

export interface TurnaroundFiguresView {
  completed: string;
  median: string;
  longest: string;
}

function figures(f: { count: number; medianSeconds: number; maxSeconds: number }): TurnaroundFiguresView {
  return f.count === 0
    ? { completed: '0', median: 'None yet', longest: 'None yet' }
    : { completed: String(f.count), median: durationText(f.medianSeconds), longest: durationText(f.maxSeconds) };
}

export interface StageView extends TurnaroundFiguresView {
  stage: string;
  label: string;
  sla: string | null;
  /** Referrals still open past the target; above 0 the line needs attention. */
  slaOpen: number;
  byUser: ({ userName: string } & TurnaroundFiguresView)[];
}

export function stageViews(r: TurnaroundReportDto): StageView[] {
  return r.stages.map((s) => ({
    stage: s.stage,
    label: s.label,
    ...figures(s),
    sla: s.sla ? slaSentence(s.sla) : null,
    slaOpen: s.sla?.openPastTarget ?? 0,
    byUser: s.byUser.map((u) => ({ userName: u.userName, ...figures(u) })),
  }));
}

export const turnaroundIsEmpty = (r: TurnaroundReportDto): boolean => r.stages.every((s) => s.count === 0 && !s.sla?.openPastTarget);

export interface DecisionMixView {
  figures: { label: string; value: string }[];
  reasons: { code: string; text: string; count: number }[];
}

/** Reason codes most frequent first (ties by text); the restricted bucket never shows a code or staff text. */
export function decisionMixView(r: DecisionMixReportDto): DecisionMixView {
  const reasons = r.reasonCodes
    .map((c) => ({ code: c.code, text: c.code === RESTRICTED_DECLINE_CODE ? 'Declined (restricted)' : c.staffText, count: c.count }))
    .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text));
  return {
    figures: [
      { label: 'Auto-approved', value: String(r.outcomes.autoApproved) },
      { label: 'Declined', value: String(r.outcomes.declined) },
      { label: 'Referred', value: String(r.outcomes.referred) },
      { label: 'Overridden', value: String(r.overridden) },
    ],
    reasons,
  };
}

export const decisionMixIsEmpty = (r: DecisionMixReportDto): boolean =>
  r.outcomes.autoApproved + r.outcomes.declined + r.outcomes.referred + r.overridden === 0 && r.reasonCodes.length === 0;

export const EMPTY_TEXT = 'No applications in this period.';

export const COLLECTIONS_EMPTY_TEXT = 'No data for this range.';
export const COLLECTIONS_NOTE = 'Cure and recovery mean the loan left the daily feed. The feed has no payments, so recovery is the overdue amount that cleared, not cash received.';
export const NO_RATE_TEXT = 'No data yet';

/** A rate string ("0.3536") as a whole percent ("35%"); null is "No data yet", never 0%. Rates are ratios, not money, so Number is fine. */
export function percentText(rate: string | null): string {
  return rate === null ? NO_RATE_TEXT : `${Math.round(Number(rate) * 100)}%`;
}

export const lowVolumeText = (cases: number): string => `Based on ${cases} cases: rates are indicative only.`;

export const collectionsIsEmpty = (r: CollectionsPerformanceDto): boolean => r.totals.cases === 0;

export interface CollectionsFigureView {
  label: string;
  value: string;
  detail: string;
}

export function collectionsFigures(t: CollectionsPerformanceFigures): CollectionsFigureView[] {
  return [
    { label: 'Contact rate', value: percentText(t.contactRate), detail: `${t.reached} of ${t.contacts} contacts reached the borrower` },
    { label: 'Promise-kept rate', value: percentText(t.promiseKeptRate), detail: `${t.kept} kept, ${t.broken} broken, ${t.open} open` },
    { label: 'Cure rate', value: percentText(t.cureRate), detail: `${t.cured} of ${t.cases} ${t.cases === 1 ? 'case' : 'cases'} cured` },
    { label: 'Overdue cleared', value: percentText(t.recoveryRate), detail: `${formatPeso(t.recovered)} of ${formatPeso(t.overdue)} overdue cleared` },
  ];
}

function collectionsRow(name: string, f: CollectionsPerformanceFigures): FunnelRowView {
  return {
    name,
    figures: [
      { label: 'Cases', value: String(f.cases) },
      { label: 'Cured', value: String(f.cured) },
      { label: 'Contacts', value: String(f.contacts) },
      { label: 'Reached', value: String(f.reached) },
      { label: 'Promises kept', value: String(f.kept) },
      { label: 'Promises broken', value: String(f.broken) },
      { label: 'Overdue', value: formatPeso(f.overdue) },
      { label: 'Recovered', value: formatPeso(f.recovered) },
    ],
  };
}

/** Bucket rows (the API lists only buckets with cases, in order), then Totals. */
export const collectionsRows = (r: CollectionsPerformanceDto): FunnelRowView[] => [...r.rows.map((b) => collectionsRow(b.bucket, b)), collectionsRow('Totals', r.totals)];
