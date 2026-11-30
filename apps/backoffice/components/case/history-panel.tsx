'use client';
import * as React from 'react';
import type { HistoryEntryDto } from '@whitebank/core/shared';
import { collapseAttempts, historyView } from '../../lib/case/history-model';
import { useFormat } from '../../lib/shared/tenant-context';
import { Alert, Section, SimulatedLabel } from '../shared/primitives';

/** The reason code and rationale; the rationale shows two lines until opened. */
function Rationale({ code, text }: { code: string; text: string }) {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="text-foreground/80">
      <p>Reason {code}</p>
      <p className={open ? 'whitespace-pre-line' : 'line-clamp-2 whitespace-pre-line'}>{text}</p>
      {text.length > 120 && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="inline-flex min-h-11 items-center text-accent-ink underline underline-offset-4">
          {open ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  );
}

/** The shared history of a case for every role (screens.md section 6): oldest first. */
export function HistoryPanel({ history, onRetry }: { history: HistoryEntryDto[] | null; onRetry: () => void }) {
  const fmt = useFormat();
  return (
    <Section title="History">
      {!history && <Alert onRetry={onRetry}>The history could not be loaded.</Alert>}
      <ol className="space-y-3 text-sm">
        {collapseAttempts(history ?? []).map((h) => {
          const v = historyView(h, fmt.money);
          return (
            <li key={h.id} className="flex flex-col sm:flex-row sm:gap-3">
              <time className="num shrink-0 text-foreground/70 sm:w-48" dateTime={h.createdAt}>{fmt.dateTimeSeconds(h.createdAt)}</time>
              <div className="min-w-0">
                <p>
                  <span className="font-medium">{v.actor}</span>: {v.sentence}
                  {v.simulated && <SimulatedLabel />}
                </p>
                {v.escalation && (
                  <p className="num text-foreground/70">Amount {v.escalation.amount}, limit {v.escalation.limit}</p>
                )}
                {v.reason && <Rationale code={v.reason.code} text={v.reason.rationale} />}
              </div>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}
