'use client';
import * as React from 'react';
import Link from 'next/link';
import { Button } from '@whitebank/ui';
import { CHANNEL_LABELS, CONTACT_CHANNELS, CONTACT_OUTCOMES, NOTE_MAX, OUTCOME_LABELS, type ContactWindowDto } from '@whitebank/core/shared';
import {
  applicationReference,
  contactErrorMessage,
  missedInstallmentLine,
  waitingInstallments,
  waitingInstallmentsNote,
  sourceLabel,
  EMPTY_CONTACT_FORM,
  historyWords,
  loadErrorMessage,
  promiseStatusWords,
  SIMULATED_NOTE,
  toContactBody,
  validateContactForm,
  windowNote,
  type ContactFormErrors,
  type ContactFormValues,
} from '../../lib/collections/collections-model';
import { useCollectionCase, useLogContact } from '../../lib/queries';
import { useFormat } from '../../lib/shared/tenant-context';
import { useUser } from '../../lib/shared/user-context';
import { Alert, Fact, inputClass, Loading, PageHeader, Section, Select, SimulatedLabel } from '../shared/primitives';

function FieldMessage({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} role="alert" className="text-sm text-danger">
      {message}
    </p>
  ) : null;
}

/** Logs a contact, and a promise when the outcome is "promise to pay". The contact rules are the API's: its refusal is shown as it is. */
function ContactForm({ id, window: contactWindow }: { id: string; window: ContactWindowDto }) {
  const log = useLogContact(id);
  const formRef = React.useRef<HTMLFormElement>(null);
  const refusalRef = React.useRef<HTMLDivElement>(null);
  // Counted up on each failed check; the effect below runs after the errors are on screen, so the field is marked invalid by then.
  const [invalidSubmits, setInvalidSubmits] = React.useState(0);
  const [values, setValues] = React.useState<ContactFormValues>(EMPTY_CONTACT_FORM);
  const [errors, setErrors] = React.useState<ContactFormErrors>({});
  const set = (name: keyof ContactFormValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    {
      setValues((v) => ({ ...v, [name]: e.target.value }));
      // A field that was wrong and has changed no longer shows its old error; the next check decides again.
      setErrors((x) => ({ ...x, [name]: undefined }));
    };
  const invalid = (name: keyof ContactFormValues) => (errors[name] ? true : undefined);

  // Keyboard and screen-reader users land on the first field that needs attention.
  React.useEffect(() => {
    if (invalidSubmits > 0) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [invalidSubmits]);
  // A refusal by the contact rules is read out, and focus stays on the form, on the message.
  React.useEffect(() => {
    if (log.isError) refusalRef.current?.focus();
  }, [log.isError, log.submittedAt]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const found = validateContactForm(values);
    setErrors(found);
    if (log.isPending) return;
    if (Object.keys(found).length > 0) {
      setInvalidSubmits((n) => n + 1);
      return;
    }
    log.mutate(toContactBody(values), {
      onSuccess: () => {
        setValues(EMPTY_CONTACT_FORM);
        setErrors({});
      },
    });
  }

  return (
    <Section title="Log a contact">
      <p className="mb-3 text-sm text-foreground/70">{windowNote(contactWindow)}</p>
      <form ref={formRef} onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label htmlFor="channel" className="text-sm font-medium">
            Channel
          </label>
          <Select id="channel" value={values.channel} onChange={set('channel')} aria-invalid={invalid('channel')} aria-describedby={errors.channel ? 'channel-error' : undefined}>
            <option value="">Choose a channel</option>
            {CONTACT_CHANNELS.map((c) => (
              <option key={c} value={c}>
                {CHANNEL_LABELS[c]}
              </option>
            ))}
          </Select>
          <FieldMessage id="channel-error" message={errors.channel} />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="outcome" className="text-sm font-medium">
            Outcome
          </label>
          <Select id="outcome" value={values.outcome} onChange={set('outcome')} aria-invalid={invalid('outcome')} aria-describedby={errors.outcome ? 'outcome-error' : undefined}>
            <option value="">Choose an outcome</option>
            {CONTACT_OUTCOMES.map((o) => (
              <option key={o} value={o}>
                {OUTCOME_LABELS[o]}
              </option>
            ))}
          </Select>
          <FieldMessage id="outcome-error" message={errors.outcome} />
        </div>
        {values.outcome === 'promise_to_pay' && (
          <>
            <div className="flex flex-col gap-1">
              <label htmlFor="promiseAmount" className="text-sm font-medium">
                Promised amount
              </label>
              <input
                id="promiseAmount"
                inputMode="decimal"
                className={inputClass}
                value={values.promiseAmount}
                onChange={set('promiseAmount')}
                aria-invalid={invalid('promiseAmount')}
                aria-describedby={errors.promiseAmount ? 'promiseAmount-error' : undefined}
                placeholder="5000.00"
              />
              <FieldMessage id="promiseAmount-error" message={errors.promiseAmount} />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="promiseDate" className="text-sm font-medium">
                Promised date
              </label>
              <input
                id="promiseDate"
                type="date"
                className={inputClass}
                value={values.promiseDate}
                onChange={set('promiseDate')}
                aria-invalid={invalid('promiseDate')}
                aria-describedby={errors.promiseDate ? 'promiseDate-error' : undefined}
              />
              <FieldMessage id="promiseDate-error" message={errors.promiseDate} />
            </div>
          </>
        )}
        <div className="flex flex-col gap-1 sm:col-span-2">
          <label htmlFor="note" className="text-sm font-medium">
            Note <span className="font-normal text-foreground/70">(up to {NOTE_MAX} characters)</span>
          </label>
          <textarea
            id="note"
            rows={3}
            className={`${inputClass} h-auto py-2`}
            value={values.note}
            onChange={set('note')}
            aria-invalid={invalid('note')}
            aria-describedby={errors.note ? 'note-error' : undefined}
          />
          <FieldMessage id="note-error" message={errors.note} />
        </div>
        {log.isError && (
          <div ref={refusalRef} tabIndex={-1} className="sm:col-span-2 outline-none">
            <Alert>{contactErrorMessage(log.error)}</Alert>
          </div>
        )}
        {log.isSuccess && (
          <p role="status" className="text-sm font-medium sm:col-span-2">
            Contact logged.
          </p>
        )}
        <div className="sm:col-span-2">
          {/* aria-disabled, not disabled: a disabled button drops keyboard focus while the call runs. */}
          <Button type="submit" aria-disabled={log.isPending} className={log.isPending ? 'cursor-not-allowed opacity-70' : undefined}>
            {log.isPending ? 'Logging…' : 'Log contact'}
          </Button>
        </div>
      </form>
    </Section>
  );
}

/** One collection case: the money first, then the promise and the contact form, the contact log and the history (all simulated data). */
export function CollectionCase({ id }: { id: string }) {
  const fmt = useFormat();
  const user = useUser();
  const { data: c, error, refetch } = useCollectionCase(id);
  const appRef = c?.applicationId ? applicationReference(user.role, c.applicationId) : { text: '', href: null };
  return (
    <>
      <PageHeader title={c ? c.borrowerName : 'Collection case'}>
        <div className="flex flex-wrap items-center gap-3">
          <SimulatedLabel />
          <Link href="/collections" className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium underline-offset-4 hover:underline">
            Back to the queue
          </Link>
        </div>
      </PageHeader>
      <p className="mb-4 text-sm text-foreground/70">{SIMULATED_NOTE}</p>
      {error && <Alert onRetry={() => refetch()}>{loadErrorMessage(error)}</Alert>}
      {!c && !error && <Loading label="Loading the case" />}
      {c && (
        <>
          <section aria-label="Amount overdue" className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 rounded-lg border border-border bg-surface p-4 sm:p-5">
            <div>
              <p className="text-sm text-foreground/70">Overdue</p>
              <p className="num text-3xl font-semibold tracking-tight">{fmt.money(c.overdueAmount)}</p>
              <p className="num text-sm text-foreground/70">of {fmt.money(c.outstandingBalance)} outstanding</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-muted px-2.5 py-0.5 font-medium">
                <span aria-hidden="true" className={c.status === 'open' ? 'size-1.5 rounded-full bg-warning' : 'size-1.5 rounded-full bg-success'} />
                {c.status === 'open' ? 'Open' : 'Cured'}
              </span>
              <span className="num font-medium">
                {c.daysPastDue} days past due, bucket {c.bucket}
              </span>
            </div>
          </section>
          <div className="grid gap-4 xl:grid-cols-2">
            <div className="flex flex-col gap-4">
              <Section title="Loan">
                <dl className="grid gap-3 sm:grid-cols-2">
                  <Fact label="Account" value={c.accountNumber} />
                  <Fact label="Feed date" value={c.lastFeedDate} />
                  <Fact label="Source" value={sourceLabel(c.source)} />
                  {c.source === 'booked' && c.applicationId && (
                    <Fact
                      label="Application"
                      value={
                        appRef.href ? (
                          <>
                            <span className="font-mono uppercase">{appRef.text}</span>{' '}
                            <Link href={appRef.href} className="inline-flex min-h-11 cursor-pointer items-center font-medium underline underline-offset-4">
                              Open application
                            </Link>
                          </>
                        ) : (
                          <span className="font-mono uppercase">{appRef.text}</span>
                        )
                      }
                    />
                  )}
                </dl>
              </Section>
              {c.source === 'booked' && (
                <Section title="Missed installments" simulated>
                  <ul className="divide-y divide-border">
                    {c.missedInstallments.map((m) => (
                      <li key={m.number} className="num py-2 text-sm">
                        {missedInstallmentLine(m, fmt.money)}
                      </li>
                    ))}
                  </ul>
                  {waitingInstallmentsNote(waitingInstallments(c.missedInstallments, c.history)) && (
                    <p className="mt-2 text-sm text-foreground/70">{waitingInstallmentsNote(waitingInstallments(c.missedInstallments, c.history))}</p>
                  )}
                </Section>
              )}
              <Section title="Promise to pay">
                {c.promises.length === 0 && <p className="text-sm text-foreground/70">No promise yet.</p>}
                <ul className="divide-y divide-border">
                  {c.promises.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <span className="num font-medium">
                        {fmt.money(p.amount)} by {p.dueDate}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 font-medium">
                        <span aria-hidden="true" className={p.status === 'broken' ? 'size-1.5 rounded-full bg-danger' : p.status === 'kept' ? 'size-1.5 rounded-full bg-success' : 'size-1.5 rounded-full bg-warning'} />
                        {promiseStatusWords(p.status)}
                      </span>
                    </li>
                  ))}
                </ul>
              </Section>
              {c.status === 'open' ? (
                <ContactForm id={id} window={c.contactWindow} />
              ) : (
                <p role="status" className="rounded-md border border-border bg-muted px-3 py-2 text-sm font-medium">
                  This case is cured: the loan left the feed, so no contact or promise can be added.
                </p>
              )}
            </div>
            <div className="flex flex-col gap-4">
              <Section title="Contact log">
                {c.contacts.length === 0 && <p className="text-sm text-foreground/70">No contacts yet.</p>}
                <ul className="divide-y divide-border">
                  {c.contacts.map((k) => (
                    <li key={k.id} className="py-2 text-sm">
                      <p className="font-medium">
                        {CHANNEL_LABELS[k.channel]}: {OUTCOME_LABELS[k.outcome]}
                      </p>
                      <p className="text-foreground/70">
                        {k.collectorName}, {fmt.dateTime(k.occurredAt)}
                      </p>
                      {k.note && <p className="mt-1 [overflow-wrap:anywhere]">{k.note}</p>}
                    </li>
                  ))}
                </ul>
              </Section>
              <Section title="Case history">
                <ol className="divide-y divide-border">
                  {c.history.map((h) => (
                    <li key={h.id} className="py-2 text-sm">
                      <p className="font-medium">{historyWords(h)}
                        {h.kind === 'installment_missed' && <SimulatedLabel />}</p>
                      <p className="text-foreground/70">
                        {h.actorName}, {fmt.dateTime(h.occurredAt)}
                      </p>
                    </li>
                  ))}
                </ol>
              </Section>
            </div>
          </div>
        </>
      )}
    </>
  );
}
