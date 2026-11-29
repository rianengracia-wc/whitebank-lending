'use client';
import * as React from 'react';
import { Button } from '@whitebank/ui';
import { errorMessage } from '../lib/api';
import { RECORD_STATUS_FILTERS, RECORD_TYPE_FILTERS, recordRowView, recordsHeading, recordsQuery } from '../lib/consent-model';
import { useConsentRecords } from '../lib/queries';
import { useFormat } from '../lib/tenant-context';
import { Alert, CaseRef, Loading, Select } from './ui';

const TONE_CLASS = { success: 'text-success', danger: 'text-danger', muted: 'text-foreground/70' } as const;

/** Consent records across cases, read-only, for Compliance (PRD Compliance navigation: "Consent records"). */
export function ConsentRecords() {
  const fmt = useFormat();
  const [status, setStatus] = React.useState('');
  const [type, setType] = React.useState('');
  const { data, error, refetch } = useConsentRecords(recordsQuery(status, type));
  return (
    <section aria-labelledby="consent-records-title" className="mt-8">
      <h2 id="consent-records-title" className="text-xl font-semibold tracking-tight">Consent records</h2>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row">
        <div className="flex flex-col gap-1.5 sm:w-56">
          <label htmlFor="records-status" className="text-sm font-medium">Status</label>
          <Select id="records-status" value={status} onChange={(e) => setStatus(e.target.value)}>
            {RECORD_STATUS_FILTERS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5 sm:w-56">
          <label htmlFor="records-type" className="text-sm font-medium">Consent type</label>
          <Select id="records-type" value={type} onChange={(e) => setType(e.target.value)}>
            {RECORD_TYPE_FILTERS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </div>
        {(status || type) && (
          <Button variant="outline" className="sm:self-end" onClick={() => { setStatus(''); setType(''); }}>Clear filters</Button>
        )}
      </div>
      {error && <Alert className="mt-3" onRetry={() => refetch()}>{errorMessage(error)}</Alert>}
      {!data && !error && <Loading label="Loading consent records" />}
      {data && (
        <>
          <p role="status" className="mt-3 text-sm text-foreground/70">{recordsHeading(data.records.length, data.total)}</p>
          {data.records.length > 0 && (
            <ul className="mt-2 divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
              {data.records.map((r) => {
                const v = recordRowView(r, fmt.dateTime);
                return (
                  <li key={v.key} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-4 py-3">
                    <span className="min-w-0 flex-1 basis-40">
                      <span className="block font-semibold">{v.applicantName}</span>
                      <CaseRef id={r.applicationId} />
                    </span>
                    <span className="basis-44 text-sm">
                      <span className="block font-medium">{v.label}</span>
                      <span className={`${TONE_CLASS[v.tone]} font-semibold`}>{v.status}</span>
                    </span>
                    <span className="num basis-64 flex-1 text-sm text-foreground/70">
                      {v.detail}
                      {v.reason && <span className="block text-foreground/90">Reason: {v.reason}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
