'use client';
import Link from 'next/link';
import { errorMessage } from '../../lib/api';
import { isAboveLimitHeadroom, limitWords, recommendedTerms } from '../../lib/approvals/approval-model';
import { useApprovalQueue } from '../../lib/queries';
import { useFormat } from '../../lib/shared/tenant-context';
import { Alert, CaseRef, Initials, Loading, PageHeader, StatusBadge } from '../shared/primitives';

/** The approver's queue (screens.md section 3): recommended cases, the recommended terms as the figure. */
export function ApprovalQueue() {
  const fmt = useFormat();
  const { data, error, refetch } = useApprovalQueue();
  return (
    <div>
      <PageHeader title="Approvals" />
      {error && <Alert onRetry={() => refetch()}>{errorMessage(error)}</Alert>}
      {!data && !error && <Loading label="Loading the approvals" />}
      {data && data.length === 0 && (
        <div className="rounded-lg border border-dashed border-border p-6 text-sm">
          <p className="text-foreground/70">No recommendations are waiting for you.</p>
        </div>
      )}
      {data && data.length > 0 && (
        <>
          <p className="mb-2 text-sm text-foreground/70">{data.length} {data.length === 1 ? 'case' : 'cases'}</p>
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {data.map((r) => {
              const t = recommendedTerms(r);
              const above = isAboveLimitHeadroom(r.headroom);
              return (
                <li key={r.applicationId}>
                  <Link
                    href={`/applications/${r.applicationId}?from=approvals`}
                    className="grid items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring sm:grid-cols-[minmax(0,1fr)_auto_auto]"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <Initials name={r.applicantName} />
                      <span className="min-w-0">
                        <span className="block font-semibold">{r.applicantName}</span>
                        <span className="num block text-sm text-foreground/70">
                          <CaseRef id={r.applicationId} />
                          {r.recommendation && <> · recommended by {r.recommendation.authorName}</>}
                        </span>
                      </span>
                    </span>
                    <span className="sm:text-right">
                      <span className="num block text-lg font-semibold">{fmt.money(t.amount)} over {t.tenorMonths} months</span>
                      {(t.amount !== r.amount || t.tenorMonths !== r.tenorMonths) && (
                        <span className="num block text-sm text-foreground/70">requested {fmt.money(r.amount)} over {r.tenorMonths} months</span>
                      )}
                      <span className={above ? 'num block text-sm' : 'num hidden text-sm text-foreground/70 sm:block'}>
                        {above ? <strong className="text-danger">Above your limit</strong> : limitWords(r.headroom)}
                      </span>
                    </span>
                    <span className="flex flex-wrap items-center gap-2 sm:w-52 sm:justify-end">
                      {r.override && r.recommendation && (
                        <span className="rounded border border-border px-1.5 py-0.5 text-xs font-medium">Override {r.recommendation.reasonCode}</span>
                      )}
                      <StatusBadge status={r.status} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
