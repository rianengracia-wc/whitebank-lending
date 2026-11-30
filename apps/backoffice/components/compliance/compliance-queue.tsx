'use client';
import Link from 'next/link';
import { Pagination } from '@whitebank/ui';
import { errorMessage } from '../../lib/api';
import { complianceQueueHeading, complianceRowView } from '../../lib/compliance/compliance-model';
import { useComplianceQueuePage } from '../../lib/queries';
import { useFormat } from '../../lib/shared/tenant-context';
import { usePaging } from '../../lib/shared/use-paging';
import { Alert, CaseRef, Loading, PageHeader, StatusBadge } from '../shared/primitives';

/** Cases declined by the sanctions knockout and escalated to Compliance (screens.md section 3). The whole row opens the case. */
export function ComplianceQueue() {
  const fmt = useFormat();
  // The first read learns the total; a page past the last one is then corrected and the corrected page is read.
  const probe = useComplianceQueuePage(usePaging());
  const paging = usePaging(undefined, probe.data?.total);
  const { data: paged, error, refetch, isPlaceholderData } = useComplianceQueuePage(paging);
  const data = paged?.rows;
  const total = paged?.total ?? 0;
  return (
    <>
      <PageHeader title="Compliance queue">
        {data && total > 0 && <p className="text-sm text-foreground/70">{complianceQueueHeading(total)}</p>}
      </PageHeader>
      {error && <Alert onRetry={() => refetch()}>{errorMessage(error)}</Alert>}
      {!data && !error && <Loading label="Loading escalated cases" />}
      {data && total === 0 && <p className="text-sm text-foreground/70">No escalated cases.</p>}
      {data && total > 0 && (
        <ul aria-busy={isPlaceholderData} className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
          {data.map((r) => {
            const v = complianceRowView(r);
            return (
              <li key={v.applicationId}>
                <Link
                  href={`/applications/${v.applicationId}?from=compliance`}
                  aria-label={`${v.applicantName}, ${fmt.money(r.amount)} over ${r.tenorMonths} months, ${v.label}`}
                  className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <span className="min-w-0 flex-1 basis-40">
                    <span className="block font-semibold">{v.applicantName}</span>
                    <CaseRef id={v.applicationId} />
                  </span>
                  <span className="num basis-40 text-sm">
                    <span className="block text-base font-semibold">{fmt.money(r.amount)}</span>
                    <span className="text-foreground/70">{r.tenorMonths} months</span>
                  </span>
                  <span className="flex basis-48 flex-col items-start gap-1 text-sm">
                    <StatusBadge status="Declined" />
                    <span className="text-foreground/70">{v.label}</span>
                  </span>
                  <span className="basis-40 text-sm text-foreground/70">{fmt.dateTime(r.escalatedAt)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {data && (
        <Pagination label="Compliance queue pages" total={total} page={paging.page} size={paging.size} onPageChange={paging.setPage} onSizeChange={paging.setSize} />
      )}
    </>
  );
}
