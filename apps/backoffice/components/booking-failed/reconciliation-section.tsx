'use client';
import Link from 'next/link';
import { errorMessage } from '../../lib/api';
import {
  attemptsLabel,
  countsSentence,
  failedRowName,
  failedSummarySentence,
  findingSentence,
  hasNoDifferences,
  hasNoFailedBookings,
  mismatchRowName,
  retryOutcomeLabel,
} from '../../lib/booking-failed/reconciliation-model';
import { useBookingReconciliation } from '../../lib/queries';
import { useFormat } from '../../lib/shared/tenant-context';
import { Alert, Loading, StatusBadge } from '../shared/primitives';

const rowLink = 'flex min-h-11 flex-wrap items-start gap-x-4 gap-y-1 px-4 py-3 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring';

/** The read-only reconciliation report under the Booking failed queue (screens.md of s6c). It fails and loads on its own. */
export function ReconciliationSection() {
  const fmt = useFormat();
  const { data, error, refetch } = useBookingReconciliation();
  return (
    <section aria-labelledby="reconciliation-heading" className="mt-8 min-w-0">
      <h2 id="reconciliation-heading" className="text-lg font-semibold tracking-tight">
        Reconciliation
        <span className="ml-2 rounded border border-border px-1.5 py-0.5 text-xs font-normal text-foreground/80">Simulated</span>
      </h2>
      {error && <Alert className="mt-3" onRetry={() => refetch()}>{errorMessage(error)}</Alert>}
      {!data && !error && (
        <div className="mt-3">
          <Loading label="Loading reconciliation" rows={2} />
        </div>
      )}
      {data && (
        <div className="mt-2 space-y-4">
          <p className="text-sm text-foreground/80">{data.basis}</p>
          <p className="text-sm font-semibold">{countsSentence(data)}</p>
          {hasNoDifferences(data) ? (
            <p className="text-sm text-foreground/80">No differences found</p>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
              {data.mismatches.map((c) => (
                <li key={c.applicationId}>
                  <Link href={`/applications/${c.applicationId}?from=booking-failed`} aria-label={mismatchRowName(c)} className={rowLink}>
                    <span className="flex basis-40 flex-wrap items-center gap-2">
                      <span className="font-mono text-xs uppercase tracking-wide text-foreground/80">Ref {c.applicationId.slice(0, 8)}</span>
                      <StatusBadge status={c.status} />
                    </span>
                    <span className="min-w-0 flex-1 basis-64 space-y-1 text-sm">
                      {c.findings.map((f, i) => (
                        <span key={`${f.code}-${i}`} className="block break-words">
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
              <h3 className="text-sm font-semibold">{failedSummarySentence(data.failed)}</h3>
              <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
                {data.failed.rows.map((r) => (
                  <li key={r.applicationId}>
                    <Link href={`/applications/${r.applicationId}?from=booking-failed`} aria-label={failedRowName(r)} className={rowLink}>
                      <span className="basis-40 font-mono text-xs uppercase tracking-wide text-foreground/80">Ref {r.applicationId.slice(0, 8)}</span>
                      <span className="min-w-0 flex-1 basis-64 text-sm">
                        <span className="block break-words">{r.lastFailureReason}</span>
                        <span className="block text-foreground/80">{attemptsLabel(r.attempts)}</span>
                      </span>
                      <span className="text-sm font-semibold">{retryOutcomeLabel(r)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
