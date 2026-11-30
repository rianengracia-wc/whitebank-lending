'use client';
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CONSENT_TYPES } from '@whitebank/core/shared';
import { Button, ConfirmDialog } from '@whitebank/ui';
import { applicationSchema, CONSENT_LABELS, EMPTY_FORM, placeApiError, toNewApplication, type FieldName, type FormValues } from '../../lib/applications/application-form';
import { useFormat } from '../../lib/shared/tenant-context';
import { errorMessage } from '../../lib/api';
import { useCreateApplication, useFormLists } from '../../lib/queries';
import { Alert, PageHeader, Select, inputClass } from '../shared/primitives';

function FieldMessage({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="text-sm text-danger">
      {message}
    </p>
  ) : null;
}

export function ApplicationForm() {
  const fmt = useFormat();
  const router = useRouter();
  const { data: lists, error: loadError } = useFormLists();
  const create = useCreateApplication();
  const [confirming, setConfirming] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const values = React.useRef<FormValues | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(applicationSchema),
    defaultValues: EMPTY_FORM,
  });
  const product = lists?.products.find((p) => p.id === watch('productId'));

  async function send() {
    const v = values.current;
    if (!v) return;
    setBusy(true);
    setFormError(null);
    try {
      const created = await create.mutateAsync(toNewApplication(v));
      router.push(`/applications/${created.id}`);
    } catch (e) {
      // The entered values stay: field errors go beside their fields, anything else is one message.
      const { fields, message } = placeApiError(e);
      for (const [name, text] of fields) setError(name, { message: text });
      if (message) setFormError(message);
    } finally {
      setBusy(false);
    }
  }

  const err = (name: FieldName) => errors[name]?.message;
  const invalid = (name: FieldName) => (errors[name] ? true : undefined);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="New application" />
      {loadError && <Alert>{errorMessage(loadError)}</Alert>}
      {formError && <Alert className="mb-4">{formError}</Alert>}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <form
          onSubmit={handleSubmit((v) => {
            values.current = v;
            setConfirming(true);
          })}
          className="rounded-lg border border-border bg-surface p-5 sm:p-6"
          noValidate
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="applicantId" className="text-sm font-medium">Applicant</label>
              <Select id="applicantId" aria-invalid={invalid('applicantId')} aria-describedby="applicantId-error" {...register('applicantId')}>
                <option value="">Choose an applicant</option>
                {lists?.applicants.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </Select>
              <FieldMessage id="applicantId-error" message={err('applicantId')} />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="productId" className="text-sm font-medium">Product</label>
              <Select id="productId" aria-invalid={invalid('productId')} aria-describedby="productId-error" {...register('productId')}>
                <option value="">Choose a product</option>
                {lists?.products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
              <FieldMessage id="productId-error" message={err('productId')} />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="amount" className="text-sm font-medium">Amount ({fmt.currencyCode})</label>
              <input id="amount" inputMode="decimal" autoComplete="off" className={inputClass} aria-invalid={invalid('amount')} aria-describedby="amount-hint amount-error" {...register('amount')} />
              {product && (
                <p id="amount-hint" className="num text-sm text-foreground/70">
                  {fmt.money(product.minAmount)} to {fmt.money(product.maxAmount)}
                </p>
              )}
              <FieldMessage id="amount-error" message={err('amount')} />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="tenorMonths" className="text-sm font-medium">Tenor (months)</label>
              <input id="tenorMonths" inputMode="numeric" autoComplete="off" className={inputClass} aria-invalid={invalid('tenorMonths')} aria-describedby="tenor-hint tenorMonths-error" {...register('tenorMonths')} />
              {product && (
                <p id="tenor-hint" className="num text-sm text-foreground/70">
                  {product.minTenorMonths} to {product.maxTenorMonths} months
                </p>
              )}
              <FieldMessage id="tenorMonths-error" message={err('tenorMonths')} />
            </div>

            <hr className="border-border sm:col-span-2" />
            <fieldset className="flex flex-col gap-1 border-0 p-0 sm:col-span-2">
              <legend className="mb-1 p-0 text-sm font-medium">Consents</legend>
              {CONSENT_TYPES.map((c) => (
                <div key={c} className="flex flex-col">
                  <label className="flex min-h-11 items-center gap-3 text-sm">
                    <input type="checkbox" className="size-5 shrink-0 accent-primary" aria-invalid={invalid(c)} aria-describedby={`${c}-error`} {...register(c)} />
                    <span>{CONSENT_LABELS[c]}</span>
                  </label>
                  <FieldMessage id={`${c}-error`} message={err(c)} />
                </div>
              ))}
            </fieldset>

            <div className="flex items-center gap-4 sm:col-span-2">
              <Button type="submit" disabled={busy}>Submit application</Button>
              <Link href="/applications" className="inline-flex min-h-11 items-center text-sm font-medium text-accent-ink underline underline-offset-4">Cancel</Link>
            </div>
          </div>
        </form>

        <aside className="rounded-lg border border-border bg-surface p-5 text-sm">
          <h2 className="mb-3 text-lg font-semibold tracking-tight">What happens next</h2>
          <ol className="list-decimal space-y-3 pl-5 text-foreground/80 marker:font-semibold marker:text-foreground">
            <li>The application is checked and decided as soon as you submit it, using the rules and the simulated bureau and KYC checks.</li>
            <li>The case shows the outcome, the score and the reason codes.</li>
            <li>If it is auto-approved, accept the offer for the applicant. Loan operations then prepares the booking and a supervisor approves it.</li>
          </ol>
          {product && (
            <p className="num mt-4 border-t border-border pt-4">
              <span className="text-foreground/70">Annual rate</span> <span className="font-semibold">{fmt.rate(product.annualRate)}</span>
            </p>
          )}
        </aside>
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Submit this application?"
        description="It is decided as soon as it is submitted. The decision is recorded and cannot be changed."
        confirmLabel="Submit application"
        onConfirm={send}
      />
    </div>
  );
}