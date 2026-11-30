'use client';
import type { RuleSetStatus, RuleSetTestRunDto } from '@whitebank/core/shared';
import { Button } from '@whitebank/ui';
import { errorMessage } from '../../lib/api';
import { OUTCOME_WORDS, emptyText, listedRows, moveViews, rowLines, summarySentence, testRunNote } from '../../lib/rulesets/ruleset-test-model';
import { Alert, CaseRef, Loading, SimulatedLabel, StatusBadge } from '../shared/primitives';

/** Re-decides past applications with a version and shows what would move (AC-S9B-09). Rendering only: wording and ordering live in lib/ruleset-test-model. */
export function TestRunPanel({ version, status, result, running, error, onRun }: { version: string; status: RuleSetStatus; result: RuleSetTestRunDto | undefined; running: boolean; error: unknown; onRun: () => void }) {
  const empty = result ? emptyText(result) : null;
  const moves = result ? moveViews(result) : [];
  return (
    <section aria-label={`Test of ${version}`} className="border-t border-border pt-4">
      <h3 className="text-sm font-semibold">Test against past applications<SimulatedLabel /></h3>
      <p className="mt-1 text-sm text-foreground/70">Re-decides every past decision from its stored inputs with this version. Nothing is changed or sent to the bureau.</p>
      <Button variant="outline" onClick={() => { if (!running) onRun(); }} aria-disabled={running || undefined} className="mt-3 min-h-11 w-full sm:w-auto aria-disabled:opacity-60">{result ? 'Run again' : 'Run test'}</Button>
      {running && <Loading label="Running the test" rows={1} />}
      {error != null && !running && <Alert className="mt-3">{errorMessage(error)}</Alert>}
      <p role="status" aria-live="polite" className="mt-3 text-base font-semibold empty:hidden">{result && !running ? (empty ?? summarySentence(result)) : ''}</p>
      {result && (
        <div aria-busy={running} className={running ? 'mt-3 space-y-3 opacity-60' : 'mt-3 space-y-3'}>
          {moves.length > 0 && (
            <ul className="space-y-2 text-sm">
              {moves.map((m) => (
                <li key={`${m.from}-${m.to}-${m.against}`} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <StatusBadge status={OUTCOME_WORDS[m.from]} />
                  <span aria-hidden="true">→</span><span className="sr-only">changed to</span>
                  <StatusBadge status={OUTCOME_WORDS[m.to]} />
                  <span className="font-medium">{m.count} {m.count === 1 ? 'application' : 'applications'}</span>
                  {m.against && <span className="text-foreground/70">against {m.against}</span>}
                </li>
              ))}
            </ul>
          )}
          {!empty && (
            <ul className="divide-y divide-border rounded-md border border-border">
              {listedRows(result.rows).map((r) => {
                const t = rowLines(result, r);
                return (
                  <li key={r.applicationId} className="grid gap-2 px-3 py-3 text-sm xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,2fr)] xl:gap-4">
                    <div className="min-w-0">
                      <p className="font-medium">{r.applicantName}</p>
                      <CaseRef id={r.applicationId} />
                    </div>
                    {'notRun' in t ? (
                      <p className="text-foreground/70 md:col-span-2 xl:col-span-2">{t.notRun}</p>
                    ) : 'both' in t ? (
                      <p className="md:col-span-2 xl:col-span-2">{t.both}</p>
                    ) : (
                      <div className="grid gap-2 md:grid-cols-2 xl:col-span-2 xl:grid-cols-subgrid xl:gap-4">
                        <p>{t.stored}</p>
                        <p>{t.live}</p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <p className="text-sm text-foreground/70">{testRunNote(status)}</p>
        </div>
      )}
    </section>
  );
}
