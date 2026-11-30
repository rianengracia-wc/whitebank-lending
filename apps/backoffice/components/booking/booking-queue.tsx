'use client';
import Link from 'next/link';
import { type ApplicationStatus } from '@whitebank/core/shared';
import { errorMessage } from '../../lib/api';
import { useFormat } from '../../lib/shared/tenant-context';
import { useApplications } from '../../lib/queries';
import { CaseActions } from '../shared/case-actions';
import { Alert, Loading, PageHeader, StatusBadge } from '../shared/primitives';

const GROUPS: { title: string; status: ApplicationStatus; empty: string }[] = [
  { title: 'Ready to prepare', status: 'Offer accepted', empty: 'No accepted offers are waiting.' },
  { title: 'Waiting for approval', status: 'Pending booking approval', empty: 'No bookings are waiting for approval.' },
  { title: 'Booked', status: 'Booked', empty: 'No loans have been booked yet.' },
];

export function BookingQueue() {
  const fmt = useFormat();
  const { data, error, refetch } = useApplications();
  return (
    <>
      <PageHeader title="Booking queue" />
      {error && <Alert onRetry={() => refetch()}>{errorMessage(error)}</Alert>}
      {!data && !error && <Loading label="Loading the queue" />}
      {data && (
        <div className="flex flex-col gap-8">
          {GROUPS.map((g) => {
            const rows = data.filter((a) => a.status === g.status);
            return (
              <section key={g.status} aria-labelledby={`g-${g.status}`}>
                <div className="mb-3 flex items-center gap-2">
                  <h2 id={`g-${g.status}`} className="text-lg font-semibold tracking-tight">
                    {g.title}
                  </h2>
                  <span aria-label={`${rows.length} cases`} className="num rounded-full bg-muted px-2 py-0.5 text-sm font-medium text-foreground/70">{rows.length}</span>
                </div>
                {rows.length === 0 ? (
                  <p className="text-sm text-foreground/70">{g.empty}</p>
                ) : (
                  <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
                    {rows.map((a) => (
                      <li key={a.id} className="flex flex-col gap-3 px-4 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <Link
                              href={`/applications/${a.id}`}
                              className="inline-flex min-h-11 items-center font-semibold text-accent-ink underline underline-offset-4"
                            >
                              {a.applicantName}
                            </Link>
                            <p className="text-sm text-foreground/70">
                              <span className="num font-semibold text-foreground">{fmt.money(a.amount)}</span> over {a.tenorMonths} months
                            </p>
                          </div>
                          <StatusBadge status={a.status} />
                        </div>
                        <CaseActions application={a} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
