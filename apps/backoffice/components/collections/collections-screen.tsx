'use client';
import * as React from 'react';
import Link from 'next/link';
import { Button, cn, Pagination } from '@whitebank/ui';
import { loadErrorMessage, loadResultWords, queueHeading, SIMULATED_NOTE, sourceLabel } from '../../lib/collections/collections-model';
import { useCollectionsOverview, useCollectionsQueuePage, useLoadFeed } from '../../lib/queries';
import { usePaging } from '../../lib/shared/use-paging';
import { useFormat } from '../../lib/shared/tenant-context';
import { Alert, Loading, PageHeader, SimulatedLabel } from '../shared/primitives';

/** The Collections page (F7 steps 1 and 2): bucket overview and the collector queue, all simulated data. A bucket tile filters the queue. */
export function CollectionsScreen() {
  const fmt = useFormat();
  const [bucket, setBucket] = React.useState<string | undefined>(undefined);
  const overview = useCollectionsOverview();
  // The first call gives the page asked for; the second knows the total and corrects a page past the last one.
  const asked = usePaging();
  const queue = useCollectionsQueuePage(bucket, asked);
  const { page, size, setPage, setSize, reset } = usePaging(undefined, queue.data?.total);
  const chooseBucket = (next: string | undefined) => {
    setBucket(next);
    reset();
  };
  const load = useLoadFeed();
  return (
    <>
      <PageHeader title="Collections">
        <div className="flex flex-wrap items-center gap-3">
          <SimulatedLabel />
          <Button onClick={() => load.mutate()} disabled={load.isPending}>
            {load.isPending ? 'Loading the feed…' : 'Load the daily feed'}
          </Button>
        </div>
      </PageHeader>
      <p className="mb-4 text-sm text-foreground/70">{SIMULATED_NOTE}</p>
      {load.isError && <Alert className="mb-4">{loadErrorMessage(load.error)}</Alert>}
      {load.isSuccess && (
        <p role="status" className="mb-4 text-sm font-medium">
          {loadResultWords(load.data)}
        </p>
      )}

      {overview.error && (
        <Alert className="mb-4" onRetry={() => overview.refetch()}>
          {loadErrorMessage(overview.error)}
        </Alert>
      )}
      {!overview.data && !overview.error && <Loading label="Loading the bucket overview" rows={1} />}
      {overview.data && (
        <ul aria-label="Delinquency buckets" className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
          {overview.data.buckets.map((b) => {
            const active = bucket === b.bucket;
            return (
              <li key={b.bucket} className="min-w-0">
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => chooseBucket(active ? undefined : b.bucket)}
                  className={cn(
                    'min-h-11 w-full min-w-0 cursor-pointer [overflow-wrap:anywhere] rounded-lg border bg-surface p-3 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring',
                    active ? 'border-primary' : 'border-border',
                  )}
                >
                  <span className="block text-sm text-foreground/70">{b.bucket} days past due</span>
                  <span className="num block text-xl font-semibold">
                    {b.cases} {b.cases === 1 ? 'case' : 'cases'}
                  </span>
                  <span className="num block text-sm text-foreground/70">{fmt.money(b.overdueTotal)} overdue</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="mb-2 text-lg font-semibold tracking-tight">
        Collector queue{bucket ? `, ${bucket} days` : ''}
        {queue.data && <span className="ml-3 text-sm font-normal text-foreground/70">{queueHeading(queue.data.total)}</span>}
      </h2>
      {queue.error && <Alert onRetry={() => queue.refetch()}>{loadErrorMessage(queue.error)}</Alert>}
      {!queue.data && !queue.error && <Loading label="Loading the collector queue" />}
      {queue.data && queue.data.total === 0 && (
        <p className="text-sm text-foreground/70">No open cases. Load the daily feed to open cases for the delinquent loans.</p>
      )}
      {queue.data && queue.data.items.length > 0 && (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
          {queue.data.items.map((c) => (
            <li key={c.id}>
              <Link
                href={`/collections/${c.id}`}
                aria-label={`${c.borrowerName}, ${c.daysPastDue} days past due, ${fmt.money(c.overdueAmount)} overdue, ${sourceLabel(c.source)}`}
                className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="min-w-0 flex-1 basis-40">
                  <span className="block font-semibold">
                    {c.borrowerName}
                    <span
                      className={cn(
                        'ml-2 inline-block rounded-full px-2 py-0.5 align-middle text-xs font-medium',
                        c.source === 'booked' ? 'bg-info text-white' : 'bg-muted text-foreground/70',
                      )}
                    >
                      {sourceLabel(c.source)}
                    </span>
                  </span>
                  <span className="font-mono text-xs uppercase tracking-wide text-foreground/70">{c.accountNumber}</span>
                </span>
                <span className="num basis-32 text-sm">
                  <span className="block text-base font-semibold">{c.daysPastDue} days</span>
                  <span className="text-foreground/70">bucket {c.bucket}</span>
                </span>
                <span className="num basis-40 text-sm">
                  <span className="block text-base font-semibold">{fmt.money(c.overdueAmount)}</span>
                  <span className="text-foreground/70">of {fmt.money(c.outstandingBalance)}</span>
                </span>
                <span className="basis-44 text-sm text-foreground/70">
                  {c.openPromise ? `Promise: ${fmt.money(c.openPromise.amount)} by ${c.openPromise.dueDate}` : 'No promise'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {queue.data && queue.data.total > 0 && (
        <Pagination label="Collections queue pages" total={queue.data.total} page={page} size={size} onPageChange={setPage} onSizeChange={setSize} />
      )}
    </>
  );
}
