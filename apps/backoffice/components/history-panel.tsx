'use client';
import type { HistoryEntryDto } from '@whitebank/core/shared';
import { historyLine } from '../lib/case-model';
import { useFormat } from '../lib/tenant-context';
import { Alert, Section } from './ui';

/** The shared history of a case for every role (screens.md section 6). */
export function HistoryPanel({ history, onRetry }: { history: HistoryEntryDto[] | null; onRetry: () => void }) {
  const fmt = useFormat();
  return (
    <Section title="History">
      {!history && <Alert onRetry={onRetry}>The history could not be loaded.</Alert>}
      <ol className="space-y-2 text-sm">
        {(history ?? []).map((h) => (
          <li key={h.id} className="flex flex-col sm:flex-row sm:gap-3">
            <time className="num shrink-0 text-foreground/70 sm:w-40" dateTime={h.createdAt}>{fmt.dateTime(h.createdAt)}</time>
            <span>{historyLine(h)}</span>
          </li>
        ))}
      </ol>
    </Section>
  );
}
