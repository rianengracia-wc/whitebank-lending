import { useEffect, useId, useRef } from 'react';
import { Button } from './button';
import { Select } from './select';

const DEFAULT_SIZES = [10, 25, 50, 100];

export interface PaginationProps {
  /** Rows in the whole list, not on this page. */
  total: number;
  /** The current page, from 1. */
  page: number;
  size: number;
  onPageChange: (page: number) => void;
  onSizeChange: (size: number) => void;
  /** Names the landmark, for example "Applications pages". */
  label: string;
  sizes?: readonly number[];
}

/** The pager under a list: the count line, Previous and Next, the page position and the rows per page. Presentational only: the screen owns the page and the data. */
export function Pagination({ total, page, size, onPageChange, onSizeChange, label, sizes = DEFAULT_SIZES }: PaginationProps) {
  const selectId = useId();
  const navRef = useRef<HTMLElement>(null);
  const pressed = useRef<'previous' | 'next' | null>(null);

  const last = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(1, page), last);

  // After a move, focus stays on the pressed button; when that button is now disabled it goes to the other one.
  useEffect(() => {
    const was = pressed.current;
    pressed.current = null;
    if (!was) return;
    const find = (key: string) => navRef.current?.querySelector<HTMLButtonElement>('[data-pager="' + key + '"]') ?? null;
    const target = find(was);
    const other = find(was === 'next' ? 'previous' : 'next');
    (target && !target.disabled ? target : other)?.focus();
  }, [current]);

  if (total <= 0) return null;

  const first = (current - 1) * size + 1;
  const end = Math.min(current * size, total);
  const position = `Page ${current} of ${last}`;
  const count = `Showing ${first} to ${end} of ${total}`;
  const status = (
    <p aria-live="polite" data-pager-status className="text-sm text-foreground/70">
      {count}
      <span className="sr-only">, {position.toLowerCase()}</span>
    </p>
  );

  // Fewer rows than the smallest page size leaves nothing to choose; otherwise the size stays, so a larger choice can be undone.
  const chooseSize = total > Math.min(...sizes);
  if (last === 1 && !chooseSize) {
    return <nav aria-label={label} className="mt-4">{status}</nav>;
  }

  return (
    <nav ref={navRef} aria-label={label} className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      {status}
      {last > 1 && (
      <div className="flex items-center justify-between gap-3 sm:justify-center">
        <Button
          data-pager="previous"
          variant="outline"
          className="min-w-11 flex-1 sm:flex-none"
          aria-label="Previous page"
          disabled={current <= 1}
          onClick={() => {
            pressed.current = 'previous';
            onPageChange(current - 1);
          }}
        >
          Previous
        </Button>
        <span className="text-sm tabular-nums">{position}</span>
        <Button
          data-pager="next"
          variant="outline"
          className="min-w-11 flex-1 sm:flex-none"
          aria-label="Next page"
          disabled={current >= last}
          onClick={() => {
            pressed.current = 'next';
            onPageChange(current + 1);
          }}
        >
          Next
        </Button>
      </div>
      )}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
        <label htmlFor={selectId} className="text-sm text-foreground/70">Rows per page</label>
        <Select id={selectId} value={size} onChange={(event) => onSizeChange(Number(event.target.value))} className="sm:w-24">
          {sizes.map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </Select>
      </div>
    </nav>
  );
}
