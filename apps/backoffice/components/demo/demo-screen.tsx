'use client';
import * as React from 'react';
import { Button, cn, Pagination } from '@whitebank/ui';
import type { BookedLoanDto } from '@whitebank/core/shared';
import {
  canUseDemoPage,
  EMPTY_MARK_FORM,
  FAILURE_BUTTONS,
  isDemoModeOff,
  isArmed,
  otherSwitchRows,
  switchErrorMessage,
  switchesToClear,
  switchLabel,
  switchSummary,
  switchWords,
  markErrorMessage,
  markFieldErrors,
  markResultWords,
  missedWords,
  tenorWords,
  toMarkBody,
  validateMarkForm,
  type MarkFormErrors,
  type MarkFormValues,
} from '../../lib/demo/demo-model';
import { useBookedLoansPage, useClearSimulators, useMarkMissed, useSetSimulator, useSimulators } from '../../lib/queries';
import { usePaging } from '../../lib/shared/use-paging';
import { useFormat } from '../../lib/shared/tenant-context';
import { useUser } from '../../lib/shared/user-context';
import { Alert, inputClass, Loading, PageHeader, Section, Select, SimulatedLabel } from '../shared/primitives';

function MarkForm({ loan }: { loan: BookedLoanDto }) {
  const fmt = useFormat();
  const mark = useMarkMissed(loan.accountNumber);
  const formRef = React.useRef<HTMLFormElement>(null);
  const [values, setValues] = React.useState<MarkFormValues>(EMPTY_MARK_FORM);
  const [errors, setErrors] = React.useState<MarkFormErrors>({});
  const [invalidSubmits, setInvalidSubmits] = React.useState(0);
  const set = (name: keyof MarkFormValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setValues((v) => ({ ...v, [name]: e.target.value }));
    // A field that was wrong and has changed no longer shows its old error, from this form or from the API's last answer.
    setErrors((x) => ({ ...x, [name]: undefined }));
    if (mark.isError) mark.reset();
  };

  // Focus lands on the first invalid field once the errors are on screen.
  React.useEffect(() => {
    if (invalidSubmits > 0) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [invalidSubmits]);

  const fieldErrors = { ...errors, ...(mark.isError ? markFieldErrors(mark.error) : {}) };
  const alertText = mark.isError && Object.keys(markFieldErrors(mark.error)).length === 0 ? markErrorMessage(mark.error) : null;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mark.isPending) return;
    const found = validateMarkForm(values, loan);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setInvalidSubmits((n) => n + 1);
      return;
    }
    mark.mutate(toMarkBody(values), { onSuccess: () => setValues((v) => ({ ...v, installment: '' })) });
  }

  const installments = Array.from({ length: loan.tenorMonths }, (_, i) => i + 1);
  return (
    <Section title="Mark an installment missed" simulated>
      <p className="mb-3 text-sm">
        <span className="font-medium">{loan.borrowerName}</span> <span className="font-mono text-xs uppercase tracking-wide text-foreground/70">{loan.accountNumber}</span>
      </p>
      <form ref={formRef} onSubmit={submit} noValidate className="grid max-w-2xl gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label htmlFor="installment" className="text-sm font-medium">
            Installment
          </label>
          <Select id="installment" value={values.installment} onChange={set('installment')} aria-invalid={fieldErrors.installment ? true : undefined} aria-describedby={fieldErrors.installment ? 'installment-error' : undefined}>
            <option value="">Choose an installment</option>
            {installments.map((n) => {
              const missed = loan.missedInstallments.includes(n);
              return (
                <option key={n} value={n} disabled={missed}>
                  {n}
                  {missed ? ' (missed)' : ''}
                </option>
              );
            })}
          </Select>
          {fieldErrors.installment && (
            <p id="installment-error" role="alert" className="text-sm text-danger">
              {fieldErrors.installment}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="daysPastDue" className="text-sm font-medium">
            Days past due
          </label>
          <input
            id="daysPastDue"
            type="number"
            inputMode="numeric"
            min={1}
            max={365}
            className={inputClass}
            value={values.daysPastDue}
            onChange={set('daysPastDue')}
            aria-invalid={fieldErrors.daysPastDue ? true : undefined}
            aria-describedby={fieldErrors.daysPastDue ? 'daysPastDue-error' : 'daysPastDue-hint'}
          />
          {fieldErrors.daysPastDue ? (
            <p id="daysPastDue-error" role="alert" className="text-sm text-danger">
              {fieldErrors.daysPastDue}
            </p>
          ) : (
            <p id="daysPastDue-hint" className="text-sm text-foreground/70">
              1 to 365
            </p>
          )}
        </div>
        {alertText && (
          <div className="sm:col-span-2">
            <Alert>{alertText}</Alert>
          </div>
        )}
        <div className="sm:col-span-2">
          <Button type="submit" aria-disabled={mark.isPending} className={mark.isPending ? 'cursor-not-allowed opacity-70' : undefined}>
            {mark.isPending ? 'Marking…' : 'Mark missed'}
          </Button>
          <p className="mt-2 text-sm text-foreground/70">A mark cannot be undone.</p>
        </div>
        {mark.isSuccess && (
          <p role="status" className="rounded-md border border-border bg-muted px-3 py-2 text-sm font-medium sm:col-span-2">
            {markResultWords(mark.data, fmt.money)}
          </p>
        )}
      </form>
    </Section>
  );
}

const DISABLED = 'cursor-not-allowed opacity-70';

function SimulateFailure() {
  const sims = useSimulators();
  const set = useSetSimulator();
  const clear = useClearSimulators();
  const pending = set.isPending || clear.isPending;
  const busy = React.useRef(false);
  const toClear = sims.data ? switchesToClear(sims.data) : [];
  const refusal = set.error ?? clear.error;
  const press = (run: () => void) => () => {
    if (pending || busy.current) return;
    busy.current = true; // the query cache reports pending a tick late, so a fast second press needs this
    set.reset(); // a refusal from the last press is gone once the next one starts
    clear.reset();
    run();
  };
  React.useEffect(() => {
    if (!pending) busy.current = false;
  }, [pending]);
  const clearDisabled = pending || toClear.length === 0;
  const anyArmed = toClear.length > 0;

  return (
    <Section title="Simulate a failure" simulated>
      {sims.error && isDemoModeOff(sims.error) && (
        <p role="status" className="rounded-md border border-border bg-muted px-3 py-2 text-sm font-medium">
          Demo mode is off, so the failure switches cannot be changed.
        </p>
      )}
      {sims.error && !isDemoModeOff(sims.error) && <Alert onRetry={() => sims.refetch()}>{switchErrorMessage(sims.error)}</Alert>}
      {!sims.data && !sims.error && <Loading label="Loading the switches" />}
      {sims.data && (
        <div className="flex flex-col gap-4">
          <p aria-live="polite" aria-atomic="true" className={cn('rounded-md border px-3 py-2 text-sm font-medium', anyArmed ? 'border-warning/40 bg-warning-soft text-warning' : 'border-border bg-muted')}>
            {switchSummary(sims.data)}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {FAILURE_BUTTONS.map((b) => (
              <div key={b.name} role="group" aria-label={switchLabel(b.name)} className="flex flex-col items-start gap-2 rounded-md border border-border p-3">
                <Button type="button" aria-disabled={pending} className={pending ? DISABLED : undefined} onClick={press(() => set.mutate({ name: b.name, body: b.body }))}>
                  {set.isPending && set.variables?.name === b.name ? 'Setting…' : b.label}
                </Button>
                <span className={cn('num rounded-md border px-2 py-0.5 text-sm font-medium', isArmed(sims.data[b.name]) ? 'border-warning/40 bg-warning-soft text-warning' : 'border-border bg-muted')}>{switchWords(sims.data[b.name])}</span>
                <p className="text-sm text-foreground/70">{b.effect}</p>
              </div>
            ))}
          </div>
          {refusal && <Alert>{switchErrorMessage(refusal)}</Alert>}
          <ul aria-label="Other switches" className="grid gap-x-6 gap-y-1 text-sm text-foreground/80 sm:grid-cols-2">
            {otherSwitchRows(sims.data).map((r) => (
              <li key={r.name}>
                <span className="font-medium">{r.label}:</span> <span className="num">{r.words}</span>
              </li>
            ))}
          </ul>
          <div>
            <Button type="button" variant="outline" aria-disabled={clearDisabled} className={clearDisabled ? DISABLED : undefined} onClick={() => !clearDisabled && press(() => clear.mutate(toClear))()}>
              {clear.isPending ? 'Clearing…' : 'Clear all failures'}
            </Button>
          </div>
        </div>
      )}
    </Section>
  );
}

function DemoOperator() {
  // The first call gives the page asked for; the second knows the total and corrects a page past the last one.
  const asked = usePaging('loans');
  const loans = useBookedLoansPage(asked);
  const { page, size, setPage, setSize } = usePaging('loans', loans.data?.total);
  const [selected, setSelected] = React.useState<string | null>(null);
  const loan = loans.data?.items.find((l) => l.accountNumber === selected) ?? null;
  return (
    <>
      <SimulateFailure />
      <Section title="Booked loans" simulated>
        {loans.error && <Alert onRetry={() => loans.refetch()}>{markErrorMessage(loans.error)}</Alert>}
        {!loans.data && !loans.error && <Loading label="Loading the booked loans" />}
        {loans.data?.total === 0 && <p className="text-sm text-foreground/70">No loan has been booked yet. Book one through the F1 or F2 flow first.</p>}
        {loans.data && loans.data.items.length > 0 && (
          <ul className="divide-y divide-border">
            {loans.data.items.map((l) => (
              <li key={l.accountNumber} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <span className="min-w-0 flex-1 basis-40">
                  <span className="block font-semibold">{l.borrowerName}</span>
                  <span className="font-mono text-xs uppercase tracking-wide text-foreground/70">{l.accountNumber}</span>
                </span>
                <span className="num basis-36 text-sm">{tenorWords(l.tenorMonths)}</span>
                <span className="num basis-36 text-sm text-foreground/70">{missedWords(l.missedInstallments)}</span>
                <Button
                  type="button"
                  aria-pressed={selected === l.accountNumber}
                  aria-label={`Choose ${l.borrowerName}, ${l.accountNumber}`}
                  className={cn(selected === l.accountNumber && 'ring-2 ring-ring')}
                  onClick={() => setSelected(l.accountNumber)}
                >
                  Choose loan
                </Button>
              </li>
            ))}
          </ul>
        )}
        {loans.data && loans.data.total > 0 && (
          <Pagination label="Booked loans pages" total={loans.data.total} page={page} size={size} onPageChange={setPage} onSizeChange={setSize} />
        )}
      </Section>
      {loan && <MarkForm key={loan.accountNumber} loan={loan} />}
    </>
  );
}

/** The demo operator's page: make a booked loan go delinquent so the next feed load opens a Collections case. Simulated data. */
export function DemoScreen() {
  const user = useUser();
  return (
    <>
      <PageHeader title="Demo operator">
        <SimulatedLabel />
      </PageHeader>
      <p className="mb-4 text-sm text-foreground/70">Switch on a failure to show how a booking or a bureau check fails, or mark a booked loan&apos;s installment missed; Collections picks that up at the next feed load.</p>
      {canUseDemoPage(user.role) ? (
        <div className="flex flex-col gap-4">
          <DemoOperator />
        </div>
      ) : (
        <Alert>Only the demo operator can use this page.</Alert>
      )}
    </>
  );
}
