'use client';
import Link from 'next/link';
import { errorMessage } from '../../lib/api';
import { complianceQueueHeading, complianceRowView } from '../../lib/compliance/compliance-model';
import { useComplianceQueue } from '../../lib/queries';
import { useFormat } from '../../lib/shared/tenant-context';
import { Alert, CaseRef, Loading, PageHeader, StatusBadge } from '../shared/primitives';

/** Cases declined by the sanctions knockout and escalated to Compliance (screens.md section 3). The whole row opens the case. */
export function ComplianceQueue() {
  const fmt = useFormat();
  const { data, error, refetch } = useComplianceQueue();
  return (
    <>
      <PageHeader title="Compliance queue">
        {data && data.length > 0 && <p className="text-sm text-foreground/70">{complianceQueueHeading(data.length)}</p>}
      </PageHeader>
      {error && <Alert onRetry={() => refetch()}>{errorMessage(error)}</Alert>}
      {!data && !error && <Loading label="Loading escalated cases" />}
      {data && data.length === 0 && <p className="text-sm text-foreground/70">No escalated cases.</p>}
      {data && data.length > 0 && (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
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
    </>
  );
}
