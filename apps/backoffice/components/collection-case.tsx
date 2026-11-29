'use client';
import * as React from 'react';
import Link from 'next/link';
import { Button } from '@whitebank/ui';
import { CHANNEL_LABELS, CONTACT_CHANNELS, CONTACT_OUTCOMES, NOTE_MAX, OUTCOME_LABELS } from '@whitebank/core/shared';
import {
  contactErrorMessage,
  EMPTY_CONTACT_FORM,
  historyWords,
  loadErrorMessage,
  promiseStatusWords,
  SIMULATED_NOTE,
  toContactBody,
  validateContactForm,
  type ContactFormErrors,
  type ContactFormValues,
} from '../lib/collections-model';
import { useCollectionCase, useLogContact } from '../lib/queries';
import { useFormat } from '../lib/tenant-context';
import { Alert, Fact, inputClass, Loading, PageHeader, Section, Select, SimulatedLabel } from './ui';

function FieldMessage({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="text-sm text-danger">
      {message}
    </p>
  ) : null;
}

/** Logs a contact, and a promise when the outcome is "promise to pay". The contact rules are the API's: its refusal is shown as it is. */
function ContactForm({ id }: { id: string }) {
  const log = useLogContact(id);
  const [values, setValues] = React.useState<ContactFormValues>(EMPTY_CONTACT_FORM);
  const [errors, setErrors] = React.useState<ContactFormErrors>({});
  const set = (name: keyof ContactFormValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setValues((v) => ({ ...v, [name]: e.target.value }));
  const invalid = (name: keyof ContactFormValues) => (errors[name] ? true : undefined);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const found = validateContactForm(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    log.mutate(toContactBody(values), {
      onSuccess: () => {
        setValues(EMPTY_CONTACT_FORM);
        setErrors({});
      },
    });
  }

  return (
    <Section title="Log a contact">
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label htmlFor="channel" className="text-sm font-medium">
            Channel
          </label>
          <Select id="channel" value={values.channel} onChange={set('channel')} aria-invalid={invalid('channel')} aria-describedby="channel-error">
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
          <Select id="outcome" value={values.outcome} onChange={set('outcome')} aria-invalid={invalid('outcome')} aria-describedby="outcome-error">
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
                aria-describedby="promiseAmount-error"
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
                aria-describedby="promiseDate-error"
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
            aria-describedby="note-error"
          />
          <FieldMessage id="note-error" message={errors.note} />
        </div>
        {log.isError && <Alert className="sm:col-span-2">{contactErrorMessage(log.error)}</Alert>}
        {log.isSuccess && (
          <p role="status" className="text-sm font-medium sm:col-span-2">
            Contact logged.
          </p>
        )}
        <div className="sm:col-span-2">
          <Button type="submit" disabled={log.isPending}>
            {log.isPending ? 'Logging…' : 'Log contact'}
          </Button>
        </div>
      </form>
    </Section>
  );
}

/** One collection case: the loan figures, the contact form, the promise, the contact log and the case history (all simulated data). */
export function CollectionCase({ id }: { id: string }) {
  const fmt = useFormat();
  const { data: c, error, refetch } = useCollectionCase(id);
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
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="flex flex-col gap-4">
            <Section title="Loan" simulated>
              <dl className="grid gap-3 sm:grid-cols-2">
                <Fact label="Account" value={c.accountNumber} />
                <Fact label="Status" value={c.status === 'open' ? 'Open' : 'Cured'} />
                <Fact label="Days past due" value={`${c.daysPastDue} (bucket ${c.bucket})`} />
                <Fact label="Overdue" value={fmt.money(c.overdueAmount)} />
                <Fact label="Outstanding balance" value={fmt.money(c.outstandingBalance)} />
                <Fact label="Feed date" value={c.lastFeedDate} />
              </dl>
            </Section>
            {c.status === 'open' ? (
              <ContactForm id={id} />
            ) : (
              <p role="status" className="rounded-md border border-border bg-muted px-3 py-2 text-sm font-medium">
                This case is cured: the loan left the feed, so no contact or promise can be added.
              </p>
            )}
            <Section title="Promise to pay">
              {c.promises.length === 0 && <p className="text-sm text-foreground/70">No promise yet.</p>}
              <ul className="divide-y divide-border">
                {c.promises.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span className="num font-medium">
                      {fmt.money(p.amount)} by {p.dueDate}
                    </span>
                    <span className="rounded-full bg-muted px-2.5 py-0.5 font-medium">{promiseStatusWords(p.status)}</span>
                  </li>
                ))}
              </ul>
            </Section>
          </div>
          <div className="flex flex-col gap-4">
            <Section title="Contact log" simulated>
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
            <Section title="Case history" simulated>
              <ol className="divide-y divide-border">
                {c.history.map((h) => (
                  <li key={h.id} className="py-2 text-sm">
                    <p className="font-medium">{historyWords(h)}</p>
                    <p className="text-foreground/70">
                      {h.actorName}, {fmt.dateTime(h.occurredAt)}
                    </p>
                  </li>
                ))}
              </ol>
            </Section>
          </div>
        </div>
      )}
    </>
  );
}
