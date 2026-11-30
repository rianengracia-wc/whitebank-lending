import * as React from 'react';
import { Button, cn } from '@whitebank/ui';
import { statusTone } from '../../lib/shared/status';

export const inputClass =
  'h-11 w-full rounded-md border border-border bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring aria-[invalid=true]:border-danger';

/** A select drawn like our inputs: same height, border and focus, with a clear chevron. The option list stays the browser's own, which is the most accessible choice and works best on phones. */
export function Select({ className, children, ...props }: React.ComponentProps<'select'>) {
  return (
    <div className="relative">
      <select className={cn(inputClass, 'cursor-pointer appearance-none pr-10', className)} {...props}>
        {children}
      </select>
      <svg aria-hidden="true" viewBox="0 0 20 20" className="pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 text-foreground/60" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="m5 8 5 5 5-5" />
      </svg>
    </div>
  );
}

/** One h1 per page: pages render this and nothing else renders an h1. */
export function PageHeader({ title, children, className = 'mb-6' }: { title: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn(className, 'flex flex-wrap items-center justify-between gap-3')}>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {children}
    </div>
  );
}

/** An error or notice in words, announced to screen readers. With `onRetry` it offers the way out. */
export function Alert({ children, className, onRetry }: { children: React.ReactNode; className?: string; onRetry?: () => void }) {
  return (
    <div role="alert" className={cn('flex flex-wrap items-center justify-between gap-3 rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger', className)}>
      <p>{children}</p>
      {onRetry && (
        <Button variant="outline" onClick={onRetry} className="h-9">
          Try again
        </Button>
      )}
    </div>
  );
}

/** A quiet loading state: the words stay for screen readers, the bars show where content will land. */
export function Loading({ label, rows = 3 }: { label: string; rows?: number }) {
  return (
    <div role="status" className="max-w-3xl">
      <p className="text-sm text-foreground/70">{label}</p>
      <div aria-hidden="true" className="mt-3 space-y-2">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="h-12 animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
        ))}
      </div>
    </div>
  );
}

export function SimulatedLabel() {
  return (
    <span className="ml-2 rounded border border-border px-1.5 py-0.5 text-xs font-normal text-foreground/70">
      Simulated
    </span>
  );
}

const TONES = {
  neutral: 'bg-muted text-foreground',
  info: 'bg-info-soft text-info',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
};

/** The status in words with a tone and a dot, so colour is never the only signal. */
export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-medium', TONES[statusTone(status)])}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {label ?? status}
    </span>
  );
}

/** A short reference for a case, derived from its id, in the mono face. */
export function CaseRef({ id }: { id: string }) {
  return <span className="font-mono text-xs uppercase tracking-wide text-foreground/70">Ref {id.slice(0, 8)}</span>;
}

/** Initials in a soft disc, so a name is recognisable at a glance in a list. */
export function Initials({ name }: { name: string }) {
  const letters = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return (
    <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-xs font-bold text-foreground/70">
      {letters}
    </span>
  );
}

/** A bordered card with a heading; the shared building block of case pages. */
export function Section({ title, children, simulated }: { title: string; children: React.ReactNode; simulated?: boolean }) {
  return (
    <section className="rounded-lg border border-border bg-surface p-4 sm:p-5">
      <h2 className="mb-3 text-lg font-semibold tracking-tight">
        {title}
        {simulated && <SimulatedLabel />}
      </h2>
      {children}
    </section>
  );
}

export function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 text-sm sm:block">
      <dt className="text-foreground/70">{label}</dt>
      <dd className="num min-w-0 font-medium [overflow-wrap:anywhere]">{value}</dd>
    </div>
  );
}

/** One disclosure everywhere: chevron on the left, a 44 px summary, pointer cursor. */
export function Disclosure({ summary, children, defaultOpen, className }: { summary: React.ReactNode; children: React.ReactNode; defaultOpen?: boolean; className?: string }) {
  return (
    <details open={defaultOpen} className={cn('group', className)}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4 shrink-0 text-foreground/60 transition-transform group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="m8 5 5 5-5 5" />
        </svg>
        {summary}
      </summary>
      {children}
    </details>
  );
}
