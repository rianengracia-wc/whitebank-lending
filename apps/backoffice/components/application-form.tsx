'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CONSENT_TYPES, formatPeso } from '@whitebank/core/shared';
import { Button, ConfirmDialog } from '@whitebank/ui';
import { applicationSchema, CONSENT_LABELS, EMPTY_FORM, placeApiError, toNewApplication, type FieldName, type FormValues } from '../lib/application-form';
import { errorMessage } from '../lib/api';
import { useCreateApplication, useFormLists } from '../lib/queries';
import { Alert, PageHeader, inputClass } from './ui';

function FieldMessage({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="text-sm text-danger">
      {message}
    </p>
  ) : null;
}

export function ApplicationForm() {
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
    <>
      <PageHeader title="New application" />
      {loadError && <Alert>{errorMessage(loadError)}</Alert>}
      {formError && <Alert className="mb-4">{formError}</Alert>}
      <form
        onSubmit={handleSubmit((v) => {
          values.current = v;
          setConfirming(true);
        })}
        className="flex max-w-xl flex-col gap-5"
        noValidate
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="applicantId" className="text-sm font-medium">Applicant</label>
          <select id="applicantId" className={inputClass} aria-invalid={invalid('applicantId')} aria-describedby="applicantId-error" {...register('applicantId')}>
            <option value="">Choose an applicant</option>
            {lists?.applicants.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
          <FieldMessage id="applicantId-error" message={err('applicantId')} />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="productId" className="text-sm font-medium">Product</label>
          <select id="productId" className={inputClass} aria-invalid={invalid('productId')} aria-describedby="productId-error" {...register('productId')}>
            <option value="">Choose a product</option>
            {lists?.products.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <FieldMessage id="productId-error" message={err('productId')} />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="amount" className="text-sm font-medium">Amount (PHP)</label>
          <input id="amount" inputMode="decimal" autoComplete="off" className={inputClass} aria-invalid={invalid('amount')} aria-describedby="amount-hint amount-error" {...register('amount')} />
          {product && (
            <p id="amount-hint" className="text-sm text-foreground/70">
              {formatPeso(product.minAmount)} to {formatPeso(product.maxAmount)}
            </p>
          )}
          <FieldMessage id="amount-error" message={err('amount')} />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="tenorMonths" className="text-sm font-medium">Tenor (months)</label>
          <input id="tenorMonths" inputMode="numeric" autoComplete="off" className={inputClass} aria-invalid={invalid('tenorMonths')} aria-describedby="tenor-hint tenorMonths-error" {...register('tenorMonths')} />
          {product && (
            <p id="tenor-hint" className="text-sm text-foreground/70">
              {product.minTenorMonths} to {product.maxTenorMonths} months
            </p>
          )}
          <FieldMessage id="tenorMonths-error" message={err('tenorMonths')} />
        </div>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-medium">Consents</legend>
          {CONSENT_TYPES.map((c) => (
            <div key={c} className="flex flex-col gap-1">
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input type="checkbox" className="mt-0.5 size-5 shrink-0" aria-invalid={invalid(c)} aria-describedby={`${c}-error`} {...register(c)} />
                <span>{CONSENT_LABELS[c]}</span>
              </label>
              <FieldMessage id={`${c}-error`} message={err(c)} />
            </div>
          ))}
        </fieldset>

        <div>
          <Button type="submit" disabled={busy}>Submit application</Button>
        </div>
      </form>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Submit this application?"
        description="It is decided as soon as it is submitted. The decision is recorded and cannot be changed."
        confirmLabel="Submit application"
        onConfirm={send}
      />
    </>
  );
}
