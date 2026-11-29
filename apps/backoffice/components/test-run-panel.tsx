'use client';
import type { RuleSetTestRunDto } from '@whitebank/core/shared';
import { Button } from '@whitebank/ui';
import { errorMessage } from '../lib/api';
import { TEST_RUN_NOTE, emptyText, listedRows, moveLines, rowLines, summarySentence } from '../lib/ruleset-test-model';
import { Alert, CaseRef, Loading, SimulatedLabel } from './ui';

/** Re-decides past applications with a version and shows what would move (AC-S9B-09). Rendering only: wording and ordering live in lib/ruleset-test-model. */
export function TestRunPanel({ version, result, running, error, onRun }: { version: string; result: RuleSetTestRunDto | undefined; running: boolean; error: unknown; onRun: () => void }) {
  const empty = result ? emptyText(result) : null;
  const moves = result ? moveLines(result) : [];
  return (
    <section aria-label={`Test of ${version}`} className="rounded-md border border-border p-3">
      <h3 className="text-sm font-semibold">Test against past applications<SimulatedLabel /></h3>
      <p className="mt-1 text-sm text-foreground/70">Re-decides every past decision from its stored inputs with this version. Nothing is changed or sent to the bureau.</p>
      <Button variant="outline" onClick={onRun} disabled={running} className="mt-3 min-h-11 w-full sm:w-auto">{result ? 'Run again' : 'Run test'}</Button>
      {running && <Loading label="Running the test" rows={1} />}
      {error != null && !running && <Alert className="mt-3">{errorMessage(error)}</Alert>}
      {result && !running && (
        <div className="mt-3 space-y-3">
          <p role="status" className="text-sm font-medium">{empty && result.summary.tested === 0 ? empty : summarySentence(result)}</p>
          {empty && result.summary.tested > 0 && <p className="text-sm">{empty}</p>}
          {moves.length > 0 && (
            <ul className="space-y-1 text-sm">
              {moves.map((l) => <li key={l}>{l}</li>)}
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
          <p className="text-sm text-foreground/70">{TEST_RUN_NOTE}</p>
        </div>
      )}
    </section>
  );
}
