'use client';
import Link from 'next/link';
import { Pagination } from '@whitebank/ui';
import { errorMessage } from '../../lib/api';
import { failedRowView, queueHeading } from '../../lib/booking-failed/booking-failed-model';
import { useBookingFailedQueuePage } from '../../lib/queries';
import { useFormat } from '../../lib/shared/tenant-context';
import { usePaging } from '../../lib/shared/use-paging';
import { Alert, CaseRef, Initials, Loading, PageHeader, StatusBadge } from '../shared/primitives';
import { ReconciliationSection } from './reconciliation-section';

/** Loan ops works the bookings the core did not confirm (screens.md section 1). The whole row opens the case. */
export function BookingFailedQueue() {
  const fmt = useFormat();
  // The first read learns the total; a page past the last one is then corrected and the corrected page is read.
  const probe = useBookingFailedQueuePage(usePaging());
  const paging = usePaging(undefined, probe.data?.total);
  const { data: paged, error, refetch, isPlaceholderData } = useBookingFailedQueuePage(paging);
  const data = paged?.rows;
  const total = paged?.total ?? 0;
  const now = new Date();
  return (
    <>
      <PageHeader title="Booking failed">
        {data && <p className="text-sm text-foreground/70">{queueHeading(total)}</p>}
      </PageHeader>
      {error && <Alert onRetry={() => refetch()}>{errorMessage(error)}</Alert>}
      {!data && !error && <Loading label="Loading failed bookings" />}
      {data && total === 0 && <p className="text-sm text-foreground/70">No failed bookings. A booking that the core does not confirm appears here.</p>}
      {data && total > 0 && (
        <ul aria-busy={isPlaceholderData} className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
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
      {data && (
        <Pagination label="Booking failed pages" total={total} page={paging.page} size={paging.size} onPageChange={paging.setPage} onSizeChange={paging.setSize} />
      )}
      <ReconciliationSection />
    </>
  );
}
