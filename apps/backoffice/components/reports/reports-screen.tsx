'use client';
import { useRef, useState } from 'react';
import { Button } from '@whitebank/ui';
import { errorMessage } from '../../lib/api';
import { useCollectionsPerformanceReport, useDecisionMixReport, useFunnelReport, useTurnaroundReport } from '../../lib/queries';
import {
  buildRange,
  COLLECTIONS_EMPTY_TEXT,
  COLLECTIONS_NOTE,
  collectionsFigures,
  collectionsIsEmpty,
  collectionsRows,
  lowVolumeText,
  NO_RATE_TEXT,
  decisionMixIsEmpty,
  decisionMixView,
  EMPTY_TEXT,
  FUNNEL_COLUMNS,
  FUNNEL_NOTE,
  funnelIsEmpty,
  funnelRows,
  MIX_NOTE,
  periodText,
  presetRange,
  stageViews,
  TURNAROUND_NOTE,
  businessTimeNote,
  turnaroundIsEmpty,
} from '../../lib/reports/reports-model';
import { Alert, inputClass, Loading, PageHeader } from '../shared/primitives';

const th = 'px-3 py-2 text-left text-sm font-semibold';
const td = 'num px-3 py-2 text-sm';

/** One report: its own heading, loading, error and empty states, so one failing report never hides the others. */
function ReportSection<T>({ title, q, isEmpty, emptyText = EMPTY_TEXT, tag, children }: {
  title: string;
  q: { data?: T; error: unknown; refetch: () => unknown };
  isEmpty: (d: T) => boolean;
  emptyText?: string;
  tag?: string;
  children: (d: T) => React.ReactNode;
}) {
  const { data, error } = q;
  return (
    <section className="rounded-lg border border-border bg-surface p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {tag && <span className="rounded-full border border-border px-2 py-0.5 text-xs font-medium text-foreground/80">{tag}</span>}
      </div>
      {error ? <Alert onRetry={() => q.refetch()}>{errorMessage(error)}</Alert> : null}
      {!data && !error && <Loading label={`Loading ${title.toLowerCase()}`} rows={2} />}
      {data && (isEmpty(data) ? <p className="text-sm text-foreground/70">{emptyText}</p> : children(data))}
    </section>
  );
}

const muted = (v: string) => (v === 'None yet' ? ' text-foreground/60 font-normal' : '');

function Figures({ items, narrow }: { items: { label: string; value: string }[]; narrow?: boolean }) {
  return (
    <dl className={`grid gap-x-4 gap-y-2 text-sm sm:grid-cols-5 ${narrow ? 'grid-cols-2' : 'grid-cols-3'}`}>
      {items.map((f) => (
        <div key={f.label}>
          <dt className="text-foreground/80">{f.label}</dt>
          <dd className="num text-base font-semibold">{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Loan ops supervisor: counts and times from the case history for a period. Read only (screens.md section 1). */
export function ReportsScreen() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [range, setRange] = useState('');
  const [rangeError, setRangeError] = useState<string | null>(null);
  const toInput = useRef<HTMLInputElement>(null);
  const funnel = useFunnelReport(range);
  const turnaround = useTurnaroundReport(range);
  const mix = useDecisionMixReport(range);
  const collections = useCollectionsPerformanceReport(range);

  function apply(f: string, t: string) {
    const r = buildRange(f, t);
    setRangeError(r.error ?? null);
    if (r.error) toInput.current?.focus();
    if (r.query !== undefined) setRange(r.query);
  }

  return (
    <>
      <PageHeader title="Reports" className="mb-2" />
      <p className="mb-6 text-sm text-foreground/70">Counts and times from the case history.</p>
      <div className="space-y-6">
        <form
          aria-label="Period"
          noValidate
          className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:flex-wrap sm:items-end sm:p-5"
          onSubmit={(e) => {
            e.preventDefault();
            apply(from, to);
          }}
        >
          <label className="block text-sm font-medium sm:w-48">
            From
            <input type="date" max={to || undefined} value={from} onChange={(e) => setFrom(e.target.value)} aria-invalid={rangeError ? true : undefined} aria-describedby={rangeError ? 'range-error' : undefined} className={`${inputClass} mt-1`} />
          </label>
          <label className="block text-sm font-medium sm:w-48">
            To
            <input ref={toInput} type="date" min={from || undefined} value={to} onChange={(e) => setTo(e.target.value)} aria-invalid={rangeError ? true : undefined} aria-describedby={rangeError ? 'range-error' : undefined} className={`${inputClass} mt-1`} />
          </label>
          <Button type="submit">Show</Button>
          {([['Last 7 days', 'last7'], ['This month', 'month']] as const).map(([label, kind]) => (
            <Button
              key={kind}
              type="button"
              variant="outline"
              onClick={() => {
                const p = presetRange(kind, new Date());
                setFrom(p.from);
                setTo(p.to);
                apply(p.from, p.to);
              }}
            >
              {label}
            </Button>
          ))}
          <Button
            type="button"
            variant="outline"
            aria-pressed={range === ''}
            onClick={() => {
              setFrom('');
              setTo('');
              apply('', '');
            }}
          >
            All time
          </Button>
          {rangeError && (
            <p id="range-error" role="alert" className="w-full text-sm text-danger">
              {rangeError}
            </p>
          )}
        </form>
        <p role="status" className="text-sm font-medium">{periodText(range)}</p>

        <ReportSection title="Origination funnel" q={funnel} isEmpty={funnelIsEmpty}>
          {(d) => {
            const rows = funnelRows(d);
            return (
              <>
                <div className="max-sm:hidden overflow-x-auto">
                  <table className="w-full border-collapse">
                    <caption className="sr-only">Applications by product and stage</caption>
                    <thead>
                      <tr className="border-b border-border">
                        <th scope="col" className={th}>Product</th>
                        {FUNNEL_COLUMNS.map((c) => (
                          <th key={c.key} scope="col" className={`${th} text-right`}>{c.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {rows.map((r, i) => (
                        <tr key={r.name} className={i === rows.length - 1 ? 'font-semibold' : undefined}>
                          <th scope="row" className={`${th} font-medium`}>{r.name}</th>
                          {r.figures.map((f) => (
                            <td key={f.label} className={`${td} text-right`}>{f.value}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className="space-y-3 sm:hidden">
                  {rows.map((r) => (
                    <li key={r.name} className="rounded-md border border-border p-3">
                      <h3 className="mb-2 font-semibold">{r.name}</h3>
                      <Figures items={r.figures} />
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-sm text-foreground/70">{FUNNEL_NOTE}</p>
              </>
            );
          }}
        </ReportSection>

        <ReportSection title="Turnaround" q={turnaround} isEmpty={turnaroundIsEmpty}>
          {(d) => {
            const stages = stageViews(d);
            return (
              <>
                <div className="max-sm:hidden overflow-x-auto">
                  <table className="w-full border-collapse">
                    <caption className="sr-only">Time taken by stage</caption>
                    <thead>
                      <tr className="border-b border-border">
                        <th scope="col" className={th}>Stage</th>
                        <th scope="col" className={`${th} text-right`}>Completed</th>
                        <th scope="col" className={`${th} text-right`}>Median</th>
                        <th scope="col" className={`${th} text-right`}>Longest</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {stages.map((s) => (
                        <tr key={s.stage}>
                          <th scope="row" className={`${th} font-medium`}>{s.label}</th>
                          <td className={`${td} text-right`}>{s.completed}</td>
                          <td className={`${td} text-right${muted(s.median)}`}>{s.median}</td>
                          <td className={`${td} text-right${muted(s.longest)}`}>{s.longest}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className="space-y-3 sm:hidden">
                  {stages.map((s) => (
                    <li key={s.stage} className="rounded-md border border-border p-3">
                      <h3 className="mb-2 font-semibold">{s.label}</h3>
                      <dl className="grid grid-cols-3 gap-x-3 text-sm">
                        {[['Completed', s.completed], ['Median', s.median], ['Longest', s.longest]].map(([l, v]) => (
                          <div key={l}>
                            <dt className="text-foreground/70">{l}</dt>
                            <dd className="num font-semibold">{v}</dd>
                          </div>
                        ))}
                      </dl>
                    </li>
                  ))}
                </ul>
                {stages.map((s) => (
                  <div key={s.stage} className="mt-4">
                    {s.sla && (
                      <p className={s.slaOpen > 0 ? 'mb-2 text-base font-semibold text-danger' : 'mb-2 text-sm'}>
                        {s.slaOpen > 0 ? 'Needs attention: ' : ''}
                        {s.sla}
                      </p>
                    )}
                    {s.byUser.length > 0 && (
                      <details className="group rounded-md border border-border">
                        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">
                          <span aria-hidden className="transition-transform group-open:rotate-90">&#9656;</span>
                          By user: {s.label}
                        </summary>
                        <div className="overflow-x-auto px-1 pb-2">
                          <table className="w-full border-collapse">
                            <caption className="sr-only">{s.label} by user</caption>
                            <thead>
                              <tr className="border-b border-border">
                                <th scope="col" className={th}>User</th>
                                <th scope="col" className={`${th} text-right`}>Completed</th>
                                <th scope="col" className={`${th} text-right`}>Median</th>
                                <th scope="col" className={`${th} text-right`}>Longest</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                              {s.byUser.map((u) => (
                                <tr key={u.userName}>
                                  <th scope="row" className={`${th} font-medium`}>{u.userName}</th>
                                  <td className={`${td} text-right`}>{u.completed}</td>
                                  <td className={`${td} text-right`}>{u.median}</td>
                                  <td className={`${td} text-right`}>{u.longest}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </details>
                    )}
                  </div>
                ))}
                <p className="mt-3 text-sm text-foreground/70">{businessTimeNote(d)} {TURNAROUND_NOTE}</p>
              </>
            );
          }}
        </ReportSection>

        <ReportSection title="Decision mix" q={mix} isEmpty={decisionMixIsEmpty}>
          {(d) => {
            const v = decisionMixView(d);
            return (
              <>
                <Figures items={v.figures} narrow />
                {v.reasons.length > 0 && (
                  <>
                    <h3 className="mb-2 mt-5 text-sm font-semibold">Reasons for declines and referrals</h3>
                    <ul className="divide-y divide-border rounded-md border border-border">
                      {v.reasons.map((r) => (
                        <li key={r.code} className="flex items-baseline justify-between gap-4 px-3 py-2 text-sm">
                          <span className="min-w-0 [overflow-wrap:anywhere]">{r.text}</span>
                          <span className="num font-semibold">{r.count}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <p className="mt-3 text-sm text-foreground/70">{MIX_NOTE}</p>
              </>
            );
          }}
        </ReportSection>

        <ReportSection title="Collections performance" tag="Simulated" q={collections} isEmpty={collectionsIsEmpty} emptyText={COLLECTIONS_EMPTY_TEXT}>
          {(d) => {
            const rows = collectionsRows(d);
            return (
              <>
                {d.lowVolume && <p className="mb-3 rounded-md bg-info-soft px-3 py-2 text-sm font-medium text-info">{lowVolumeText(d.totals.cases)}</p>}
                <dl className="grid grid-cols-1 gap-x-4 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  {collectionsFigures(d.totals).map((f) => (
                    <div key={f.label}>
                      <dt className="text-foreground/80">{f.label}</dt>
                      <dd className={`num text-base font-semibold${f.value === NO_RATE_TEXT ? ' font-normal text-foreground/80' : ''}`}>{f.value}</dd>
                      <dd className="text-foreground/80">{f.detail}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-5 max-sm:hidden overflow-x-auto">
                  <table className="w-full border-collapse">
                    <caption className="sr-only">Collections by bucket</caption>
                    <thead>
                      <tr className="border-b border-border">
                        <th scope="col" className={th}>Bucket</th>
                        {rows[0].figures.map((c) => (
                          <th key={c.label} scope="col" className={`${th} text-right`}>{c.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {rows.map((r, i) => (
                        <tr key={r.name} className={i === rows.length - 1 ? 'font-semibold' : undefined}>
                          <th scope="row" className={`${th} font-medium`}>{r.name}</th>
                          {r.figures.map((f) => (
                            <td key={f.label} className={`${td} text-right`}>{f.value}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className="mt-5 space-y-3 sm:hidden">
                  {rows.map((r) => (
                    <li key={r.name} className="rounded-md border border-border p-3">
                      <h3 className="mb-2 font-semibold">{r.name}</h3>
                      <Figures items={r.figures} narrow />
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-sm text-foreground/80">{COLLECTIONS_NOTE}</p>
              </>
            );
          }}
        </ReportSection>
      </div>
    </>
  );
}
