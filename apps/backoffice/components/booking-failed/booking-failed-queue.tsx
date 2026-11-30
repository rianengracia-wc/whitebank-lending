'use client';
import Link from 'next/link';
import { errorMessage } from '../../lib/api';
import { failedRowView, queueHeading } from '../../lib/booking-failed/booking-failed-model';
import { useBookingFailedQueue } from '../../lib/queries';
import { useFormat } from '../../lib/shared/tenant-context';
import { Alert, CaseRef, Initials, Loading, PageHeader, StatusBadge } from '../shared/primitives';
import { ReconciliationSection } from './reconciliation-section';

/** Loan ops works the bookings the core did not confirm (screens.md section 1). The whole row opens the case. */
export function BookingFailedQueue() {
  const fmt = useFormat();
  const { data, error, refetch } = useBookingFailedQueue();
  const now = new Date();
  return (
    <>
      <PageHeader title="Booking failed">
        {data && <p className="text-sm text-foreground/70">{queueHeading(data.length)}</p>}
      </PageHeader>
      {error && <Alert onRetry={() => refetch()}>{errorMessage(error)}</Alert>}
      {!data && !error && <Loading label="Loading failed bookings" />}
      {data && data.length === 0 && <p className="text-sm text-foreground/70">No failed bookings. A booking that the core does not confirm appears here.</p>}
      {data && data.length > 0 && (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
          {data.map((r) => {
            const v = failedRowView(r, now);
            return (
              <li key={r.applicationId}>
                <Link
                  href={`/applications/${r.applicationId}?from=booking-failed`}
                  aria-label={`${r.applicantName}, ${fmt.money(r.amount)} over ${r.tenorMonths} months, ${v.reason}`}
                  className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <Initials name={r.applicantName} />
                  <span className="min-w-0 flex-1 basis-40">
                    <span className="block font-semibold">{r.applicantName}</span>
                    <CaseRef id={r.applicationId} />
                  </span>
                  <span className="num basis-40 text-sm">
                    <span className="block text-base font-semibold">{fmt.money(r.amount)}</span>
                    <span className="text-foreground/70">{r.tenorMonths} months</span>
                  </span>
                  <StatusBadge status="Booking failed" />
                  <span className="min-w-0 basis-64 text-sm">
                    <span className="block">{v.reason}</span>
                    <span className="block text-foreground/70">{v.attempts}</span>
                    <span className="block text-xs text-foreground/70">Key {v.keyRef}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <ReconciliationSection />
    </>
  );
}
