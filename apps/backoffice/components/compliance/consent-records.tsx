'use client';
import * as React from 'react';
import { Button, Pagination } from '@whitebank/ui';
import { errorMessage } from '../../lib/api';
import { RECORD_STATUS_FILTERS, RECORD_TYPE_FILTERS, recordRowView, recordsHeading, recordsQuery } from '../../lib/compliance/consent-model';
import { useConsentRecordsPage } from '../../lib/queries';
import { useFormat } from '../../lib/shared/tenant-context';
import { usePaging } from '../../lib/shared/use-paging';
import { Alert, CaseRef, Loading, Select } from '../shared/primitives';

/** One grid for the header and every row, so the three groups line up at desktop width and stack on a phone. */
const ROW_GRID = 'lg:grid lg:grid-cols-[minmax(14rem,1.2fr)_minmax(10rem,0.8fr)_minmax(0,2.2fr)] lg:gap-x-6';

const TONE_CLASS = { success: 'text-success', danger: 'text-danger', muted: 'text-foreground/70' } as const;

/** Consent records across cases, read-only, for Compliance (PRD Compliance navigation: "Consent records"). */
export function ConsentRecords() {
  const fmt = useFormat();
  const [status, setStatus] = React.useState('');
  const [type, setType] = React.useState('');
  const query = recordsQuery(status, type);
  // The first read learns the total; a page past the last one is then corrected and the corrected page is read.
  const probe = useConsentRecordsPage(query, usePaging('consent'));
  const paging = usePaging('consent', probe.data?.total);
  const { data, error, refetch, isPlaceholderData } = useConsentRecordsPage(query, paging);
  return (
    <section aria-labelledby="consent-records-title" className="mt-8">
      <h2 id="consent-records-title" className="text-xl font-semibold tracking-tight">Consent records</h2>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row">
        <div className="flex flex-col gap-1.5 sm:w-56">
          <label htmlFor="records-status" className="text-sm font-medium">Status</label>
          <Select id="records-status" value={status} onChange={(e) => { setStatus(e.target.value); paging.reset(); }}>
            {RECORD_STATUS_FILTERS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5 sm:w-56">
          <label htmlFor="records-type" className="text-sm font-medium">Consent type</label>
          <Select id="records-type" value={type} onChange={(e) => { setType(e.target.value); paging.reset(); }}>
            {RECORD_TYPE_FILTERS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </div>
        {(status || type) && (
          <Button variant="outline" className="sm:self-end" onClick={() => { setStatus(''); setType(''); paging.reset(); }}>Clear filters</Button>
        )}
      </div>
      {error && <Alert className="mt-3" onRetry={() => refetch()}>{errorMessage(error)}</Alert>}
      {!data && !error && <Loading label="Loading consent records" />}
      {data && (
        <>
          <p role="status" className="mt-3 text-sm text-foreground/70">{recordsHeading(data.total, data.total)}</p>
          {data.records.length > 0 && (
            <div className="mt-2 overflow-hidden rounded-lg border border-border bg-surface">
            <div aria-hidden="true" className={`hidden border-b border-border bg-muted px-4 py-2 text-sm font-medium text-foreground/80 ${ROW_GRID}`}>
              <span>Applicant</span>
              <span>Consent</span>
              <span>Last change</span>
            </div>
            <ul aria-busy={isPlaceholderData} className="divide-y divide-border">
              {data.records.map((r) => {
                const v = recordRowView(r, fmt.dateTime);
                return (
                  <li key={v.key} className={`grid gap-y-1 px-4 py-3 ${ROW_GRID}`}>
                    <span className="min-w-0">
                      <span className="block font-semibold">{v.applicantName}</span>
                      <CaseRef id={r.applicationId} />
                    </span>
                    <span className="text-sm">
                      <span className="block font-medium">{v.label}</span>
                      <span className={`${TONE_CLASS[v.tone]} font-semibold`}>{v.status}</span>
                    </span>
                    <span className="num min-w-0 text-sm text-foreground/70">
                      {v.detail}
                      {v.reason && <span className="block text-foreground/90">Reason: {v.reason}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
            </div>
          )}
          <Pagination label="Consent records pages" total={data.total} page={paging.page} size={paging.size} onPageChange={paging.setPage} onSizeChange={paging.setSize} />
        </>
      )}
    </section>
  );
}
