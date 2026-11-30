'use client';
import Link from 'next/link';
import { errorMessage } from '../../lib/api';
import {
  asOfText,
  attemptsLabel,
  countsFigures,
  failedSummarySentence,
  findingSentence,
  hasNoDifferences,
  hasNoFailedBookings,
  outcomeBadge,
} from '../../lib/booking-failed/reconciliation-model';
import { useBookingReconciliation } from '../../lib/queries';
import { useFormat } from '../../lib/shared/tenant-context';
import { Alert, CaseRef, Loading, StatusBadge } from '../shared/primitives';

const rowLink = 'flex min-h-11 flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring';

/** The read-only reconciliation report under the Booking failed queue (screens.md of s6c). It fails and loads on its own. */
export function ReconciliationSection() {
  const fmt = useFormat();
  const { data, error, refetch } = useBookingReconciliation();
  return (
    <section aria-labelledby="reconciliation-heading" className="mt-10 min-w-0 border-t border-border pt-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 id="reconciliation-heading" className="text-lg font-semibold tracking-tight">Reconciliation</h2>
        <span className="rounded border border-border px-1.5 py-0.5 text-xs font-normal text-foreground/80">Simulated</span>
        {data && <span className="text-sm text-foreground/80">{asOfText(data.generatedAt, fmt.dateTime)}</span>}
      </div>
      {error && <Alert className="mt-3" onRetry={() => refetch()}>{errorMessage(error)}</Alert>}
      {!data && !error && (
        <div className="mt-3">
          <Loading label="Loading reconciliation" rows={2} />
        </div>
      )}
      {data && (
        <div className="mt-3 space-y-5">
          <p className="max-w-prose text-sm text-foreground/80">{data.basis}</p>
          <dl className="grid grid-cols-3 gap-4 sm:max-w-md">
            {countsFigures(data).map((f) => (
              <div key={f.label}>
                <dt className="text-sm text-foreground/80">{f.label}</dt>
                <dd className={f.tone === 'danger' ? 'num text-2xl font-semibold text-danger' : 'num text-2xl font-semibold'}>{f.value}</dd>
              </div>
            ))}
          </dl>
          {hasNoDifferences(data) ? (
            <p className="text-sm text-foreground/80">No differences found</p>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
              {data.mismatches.map((c) => (
                <li key={c.applicationId}>
                  <Link href={`/applications/${c.applicationId}?from=booking-failed`} className={rowLink}>
                    <span className="min-w-0 basis-48 space-y-1">
                      <span className="block font-semibold">{c.applicantName}</span>
                      <span className="flex flex-wrap items-center gap-2">
                        <CaseRef id={c.applicationId} />
                        <StatusBadge status={c.status} />
                      </span>
                    </span>
                    <span className="min-w-0 flex-1 basis-64 space-y-1 text-sm">
                      {c.findings.map((f, i) => (
                        <span key={`${f.code}-${i}`} data-finding className="block break-words border-l-2 border-danger pl-3">
                          {findingSentence(f, fmt.money)}
                        </span>
                      ))}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {!hasNoFailedBookings(data) && (
            <div className="space-y-2">
              <h3 className="text-base font-semibold tracking-tight">{failedSummarySentence(data.failed)}</h3>
              <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
                {data.failed.rows.map((r) => {
                  const badge = outcomeBadge(r);
                  return (
                    <li key={r.applicationId}>
                      <Link href={`/applications/${r.applicationId}?from=booking-failed`} className={rowLink}>
                        <span className="min-w-0 basis-48 space-y-1">
                          <span className="block font-semibold">{r.applicantName}</span>
                          <span className="flex flex-wrap items-center gap-2">
                            <CaseRef id={r.applicationId} />
                            <StatusBadge status={badge.status} label={badge.label} />
                          </span>
                        </span>
                        <span className="min-w-0 flex-1 basis-64 text-sm">
                          <span className="block break-words">{r.lastFailureReason}</span>
                          <span className="block text-foreground/80">{attemptsLabel(r.attempts)}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
