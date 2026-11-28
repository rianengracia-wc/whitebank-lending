'use client';
import Link from 'next/link';
import { formatPeso, type ApplicationDto, type ApplicationStatus } from '@whitebank/core/shared';
import { api } from '../lib/api';
import { useLoad } from '../lib/use-load';
import { CaseActions } from './case-actions';
import { Alert, PageHeader, StatusBadge } from './ui';

const load = () => api<ApplicationDto[]>('/applications');

const GROUPS: { title: string; status: ApplicationStatus; empty: string }[] = [
  { title: 'Ready to prepare', status: 'Offer accepted', empty: 'No accepted offers are waiting.' },
  { title: 'Waiting for approval', status: 'Pending booking approval', empty: 'No bookings are waiting for approval.' },
  { title: 'Booked', status: 'Booked', empty: 'No loans have been booked yet.' },
];

export function BookingQueue() {
  const { data, error, reload } = useLoad(load);
  return (
    <>
      <PageHeader title="Booking queue" />
      {error && <Alert>{error}</Alert>}
      {!data && !error && <p className="text-sm text-foreground/70">Loading the queue</p>}
      {data && (
        <div className="flex max-w-3xl flex-col gap-8">
          {GROUPS.map((g) => {
            const rows = data.filter((a) => a.status === g.status);
            return (
              <section key={g.status} aria-labelledby={`g-${g.status}`}>
                <h2 id={`g-${g.status}`} className="mb-3 text-base font-semibold">
                  {g.title}
                </h2>
                {rows.length === 0 ? (
                  <p className="text-sm text-foreground/70">{g.empty}</p>
                ) : (
                  <ul className="divide-y divide-border rounded-md border border-border">
                    {rows.map((a) => (
                      <li key={a.id} className="flex flex-col gap-3 px-4 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <Link
                              href={`/applications/${a.id}`}
                              className="font-medium text-primary underline underline-offset-4"
                            >
                              {a.applicantName}
                            </Link>
                            <p className="text-sm text-foreground/70">
                              {formatPeso(a.amount)} over {a.tenorMonths} months
                            </p>
                          </div>
                          <StatusBadge status={a.status} />
                        </div>
                        <CaseActions application={a} onDone={reload} />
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
