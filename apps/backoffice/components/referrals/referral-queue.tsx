'use client';
import Link from 'next/link';
import { Pagination } from '@whitebank/ui';
import { errorMessage } from '../../lib/api';
import { referredText, slaInfo, triggerWords } from '../../lib/referrals/referral-model';
import { useHolidayCalendar, useReferralQueuePage } from '../../lib/queries';
import { useFormat } from '../../lib/shared/tenant-context';
import { usePaging } from '../../lib/shared/use-paging';
import { Alert, CaseRef, Initials, Loading, PageHeader, StatusBadge } from '../shared/primitives';

/** The loan officer's referred cases (screens.md section 1). The whole row opens the case. */
export function ReferralQueue() {
  const fmt = useFormat();
  // The first read learns the total; a page past the last one is then corrected and the corrected page is read.
  const probe = useReferralQueuePage(usePaging());
  const paging = usePaging(undefined, probe.data?.total);
  const { data: paged, error, refetch, isPlaceholderData } = useReferralQueuePage(paging);
  const data = paged?.rows;
  const total = paged?.total ?? 0;
  const calendar = useHolidayCalendar();
  const now = new Date();
  return (
    <>
      <PageHeader title="Referrals">
        {data && <p className="text-sm text-foreground/70">{total} referred {total === 1 ? 'case' : 'cases'}</p>}
      </PageHeader>
      {error && <Alert onRetry={() => refetch()}>{errorMessage(error)}</Alert>}
      {!data && !error && <Loading label="Loading referrals" />}
      {data && total === 0 && <p className="text-sm text-foreground/70">No referred cases. New referrals appear here.</p>}
      {data && total > 0 && (
        <ul aria-busy={isPlaceholderData} className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
          {data.map((r) => {
            const sla = slaInfo(r.referredAt, now, calendar.data ?? null);
            const trigger = triggerWords(r.primaryTrigger);
            return (
              <li key={r.applicationId}>
                <Link
                  href={`/applications/${r.applicationId}?from=referrals`}
                  aria-label={`${r.applicantName}, ${trigger ? `${trigger}, ` : ''}${fmt.money(r.amount)} over ${r.tenorMonths} months`}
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
                  <span className="basis-44 text-sm">{trigger}</span>
                  <StatusBadge status={r.status} />
                  {sla && (
                    <span className="basis-40 text-sm text-foreground/70">
                      {sla.due && <span className="block font-medium text-foreground">{sla.due}</span>}
                      {referredText(sla)}
                      <br />
                      target 1 business day
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {data && (
        <Pagination label="Referral queue pages" total={total} page={paging.page} size={paging.size} onPageChange={paging.setPage} onSizeChange={paging.setSize} />
      )}
    </>
  );
}
