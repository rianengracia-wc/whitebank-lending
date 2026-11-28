'use client';
import Link from 'next/link';
import { formatPeso, can, type ApplicationDto } from '@whitebank/core/shared';
import { Button } from '@whitebank/ui';
import { api } from '../lib/api';
import { useLoad } from '../lib/use-load';
import { useUser } from '../lib/user-context';
import { Alert, PageHeader, StatusBadge, formatWhen } from './ui';

const load = () => api<ApplicationDto[]>('/applications');

export function ApplicationsList() {
  const user = useUser();
  const { data, error } = useLoad(load);
  return (
    <>
      <PageHeader title="Applications">
        {can(user.role, 'create_application') && (
          <Button asChild>
            <Link href="/applications/new">New application</Link>
          </Button>
        )}
      </PageHeader>
      {error && <Alert>{error}</Alert>}
      {!data && !error && <p className="text-sm text-foreground/70">Loading applications</p>}
      {data && data.length === 0 && <p className="text-sm text-foreground/70">There are no applications yet.</p>}
      {data && data.length > 0 && (
        <ul className="divide-y divide-border rounded-md border border-border">
          {data.map((a) => (
            <li key={a.id}>
              <Link
                href={`/applications/${a.id}`}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="min-w-0">
                  <span className="block font-medium">{a.applicantName}</span>
                  <span className="block text-sm text-foreground/70">
                    {formatPeso(a.amount)} over {a.tenorMonths} months, opened {formatWhen(a.createdAt)}
                  </span>
                </span>
                <StatusBadge status={a.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
