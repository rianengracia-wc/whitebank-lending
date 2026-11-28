import * as React from 'react';
import { cn } from '@whitebank/ui';

export const inputClass =
  'h-10 w-full rounded-md border border-border bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring aria-[invalid=true]:border-red-700';

/** One h1 per page: pages render this and nothing else renders an h1. */
export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-xl font-semibold">{title}</h1>
      {children}
    </div>
  );
}

/** An error or notice in words, announced to screen readers. */
export function Alert({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p role="alert" className={cn('rounded-md border border-red-700/40 bg-red-50 px-3 py-2 text-sm text-red-900', className)}>
      {children}
    </p>
  );
}

export function SimulatedLabel() {
  return (
    <span className="ml-2 rounded border border-border px-1.5 py-0.5 text-xs font-normal text-foreground/70">
      Simulated
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return <span className="inline-block rounded-md bg-muted px-2 py-0.5 text-sm font-medium">{status}</span>;
}

export function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' });
}
