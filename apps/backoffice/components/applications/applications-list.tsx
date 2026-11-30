'use client';
import Link from 'next/link';
import { can } from '@whitebank/core/shared';
import { Button, Pagination } from '@whitebank/ui';
import { errorMessage } from '../../lib/api';
import { loanTerms } from '../../lib/shared/case-model';
import { useFormat } from '../../lib/shared/tenant-context';
import { useApplicationsPage } from '../../lib/queries';
import { usePaging } from '../../lib/shared/use-paging';
import { useUser } from '../../lib/shared/user-context';
import { Alert, CaseRef, Initials, Loading, PageHeader, StatusBadge } from '../shared/primitives';

export function ApplicationsList() {
  const fmt = useFormat();
  const user = useUser();
  // The first call gives the page asked for; the second knows the total and corrects a page past the last one.
  const asked = usePaging();
  const { data, error, refetch, isPlaceholderData } = useApplicationsPage({ page: asked.page, size: asked.size });
  const { page, size, setPage, setSize } = usePaging(undefined, data?.total);
  const canCreate = can(user.role, 'create_application');
  return (
    <div>
      <PageHeader title="Applications">
        {canCreate && (
          <Button asChild>
            <Link href="/applications/new">New application</Link>
          </Button>
        )}
      </PageHeader>
      {error && <Alert onRetry={() => refetch()}>{errorMessage(error)}</Alert>}
      {!data && !error && <Loading label="Loading applications" />}
      {data && data.total === 0 && (
        <div className="max-w-xl rounded-lg border border-dashed border-border p-6 text-sm">
          <p className="text-foreground/70">There are no applications yet.</p>
          {canCreate && (
            <p className="mt-2">
              <Link href="/applications/new" className="font-medium text-primary underline underline-offset-4">Start the first application</Link>
            </p>
          )}
        </div>
      )}
      {data && data.total > 0 && (
        <>
          <ul aria-busy={isPlaceholderData} className={`divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface${isPlaceholderData ? ' opacity-60' : ''}`}>
            {data.rows.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/applications/${a.id}`}
                  className="grid items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring sm:grid-cols-[minmax(0,1fr)_auto_auto]"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Initials name={a.applicantName} />
                    <span className="min-w-0">
                      <span className="block font-semibold">{a.applicantName}</span>
                      <span className="num block text-sm text-foreground/70">
                        <CaseRef id={a.id} /> · {loanTerms(a).tenorMonths} months, opened {fmt.dateTime(a.createdAt)}
                      </span>
                    </span>
                  </span>
                  <span className="num text-lg font-semibold sm:text-right">{fmt.money(loanTerms(a).amount)}</span>
                  <span className="sm:w-52 sm:text-right"><StatusBadge status={a.status} /></span>
                </Link>
              </li>
            ))}
          </ul>
          <Pagination label="Applications pages" total={data.total} page={page} size={size} onPageChange={setPage} onSizeChange={setSize} />
        </>
      )}
    </div>
  );
}