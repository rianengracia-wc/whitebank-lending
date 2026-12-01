'use client';
import Link from 'next/link';
import { type ApplicationStatus } from '@whitebank/core/shared';
import { Pagination } from '@whitebank/ui';
import { errorMessage } from '../../lib/api';
import { loanTerms } from '../../lib/shared/case-model';
import { useFormat } from '../../lib/shared/tenant-context';
import { useApplicationsPage } from '../../lib/queries';
import { usePaging } from '../../lib/shared/use-paging';
import { CaseActions } from '../shared/case-actions';
import { Alert, Loading, PageHeader, StatusBadge } from '../shared/primitives';

const GROUPS: { name: string; title: string; status: ApplicationStatus; empty: string }[] = [
  { name: 'ready', title: 'Ready to prepare', status: 'Offer accepted', empty: 'No accepted offers are waiting.' },
  { name: 'waiting', title: 'Waiting for approval', status: 'Pending booking approval', empty: 'No bookings are waiting for approval.' },
  { name: 'booked', title: 'Booked', status: 'Booked', empty: 'No loans have been booked yet.' },
];

/** One status group's own page and request, so the groups page independently. */
function useGroup(name: string, status: ApplicationStatus) {
  // The first call gives the page asked for; the second knows the total and corrects a page past the last one.
  const asked = usePaging(name);
  const query = useApplicationsPage({ status, page: asked.page, size: asked.size });
  const paging = usePaging(name, query.data?.total);
  return { query, paging };
}

function QueueGroup({ title, status, empty, query, paging }: (typeof GROUPS)[number] & ReturnType<typeof useGroup>) {
  const fmt = useFormat();
  const { data, error, refetch, isPlaceholderData } = query;
  const { page, size, setPage, setSize } = paging;
  const total = data?.total ?? 0;
  return (
    <section aria-labelledby={`g-${status}`}>
      <div className="mb-3 flex items-center gap-2">
        <h2 id={`g-${status}`} className="text-lg font-semibold tracking-tight">
          {title}
        </h2>
        {data && <span aria-label={`${total} cases`} className="num rounded-full bg-muted px-2 py-0.5 text-sm font-medium text-foreground/70">{total}</span>}
      </div>
      {error && <Alert onRetry={() => refetch()}>{errorMessage(error)}</Alert>}
      {data && total === 0 && <p className="text-sm text-foreground/70">{empty}</p>}
      {data && total > 0 && (
        <>
          <ul aria-busy={isPlaceholderData} className={`divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface${isPlaceholderData ? ' opacity-60' : ''}`}>
            {data.rows.map((a) => (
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
                      <span className="num font-semibold text-foreground">{fmt.money(loanTerms(a).amount)}</span> over {loanTerms(a).tenorMonths} months
                    </p>
                  </div>
                  <StatusBadge status={a.status} />
                </div>
                <CaseActions application={a} />
              </li>
            ))}
          </ul>
          <Pagination label={`${title} pages`} total={total} page={page} size={size} onPageChange={setPage} onSizeChange={setSize} />
        </>
      )}
    </section>
  );
}

export function BookingQueue() {
  const ready = useGroup(GROUPS[0].name, GROUPS[0].status);
  const waiting = useGroup(GROUPS[1].name, GROUPS[1].status);
  const booked = useGroup(GROUPS[2].name, GROUPS[2].status);
  const groups = [ready, waiting, booked];
  // As before, the queue appears once it has loaded; a group that failed shows its own alert beside the others.
  const loading = groups.some((g) => !g.query.data && !g.query.error);
  return (
    <>
      <PageHeader title="Booking queue" />
      {loading && <Loading label="Loading the queue" />}
      {!loading && (
        <div className="flex flex-col gap-8">
          {GROUPS.map((g, i) => (
            <QueueGroup key={g.status} {...g} {...groups[i]} />
          ))}
        </div>
      )}
    </>
  );
}
