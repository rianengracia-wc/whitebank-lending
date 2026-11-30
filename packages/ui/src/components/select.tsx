import * as React from 'react';
import { cn } from '../lib/utils';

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
