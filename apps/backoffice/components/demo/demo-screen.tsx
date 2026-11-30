'use client';
import * as React from 'react';
import { Button, cn, Pagination } from '@whitebank/ui';
import type { BookedLoanDto } from '@whitebank/core/shared';
import {
  canUseDemoPage,
  EMPTY_MARK_FORM,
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
import { useBookedLoansPage, useMarkMissed } from '../../lib/queries';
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

function DemoOperator() {
  // The first call gives the page asked for; the second knows the total and corrects a page past the last one.
  const asked = usePaging('loans');
  const loans = useBookedLoansPage(asked);
  const { page, size, setPage, setSize } = usePaging('loans', loans.data?.total);
  const [selected, setSelected] = React.useState<string | null>(null);
  const loan = loans.data?.items.find((l) => l.accountNumber === selected) ?? null;
  return (
    <>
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
      <p className="mb-4 text-sm text-foreground/70">The simulator switches are still used through the API. Here you mark a booked loan&apos;s installment missed; Collections picks it up at the next feed load.</p>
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
