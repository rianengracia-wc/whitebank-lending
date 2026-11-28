'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  CONSENT_TYPES,
  MONEY_PATTERN,
  formatPeso,
  type ApplicantDto,
  type ApplicationDto,
  type ConsentType,
  type ProductDto,
} from '@whitebank/core/shared';
import { Button, ConfirmDialog } from '@whitebank/ui';
import { api, ApiError, errorMessage } from '../lib/api';
import { useLoad } from '../lib/use-load';
import { Alert, PageHeader, inputClass } from './ui';

export const CONSENT_LABELS: Record<ConsentType, string> = {
  credit_check: 'The applicant agrees to a credit check',
  data_processing: 'The applicant agrees to the processing of their data',
  terms: 'The applicant accepts the terms and conditions',
};

const consent = z.boolean().refine((v) => v, 'This consent is required');
export const applicationSchema = z.object({
  applicantId: z.string().min(1, 'Choose an applicant'),
  productId: z.string().min(1, 'Choose a product'),
  // Money stays a string end to end; the pattern is only a shape check.
  amount: z.string().trim().regex(MONEY_PATTERN, 'Enter an amount in pesos with at most two decimals'),
  tenorMonths: z.string().trim().regex(/^[1-9]\d{0,2}$/, 'Enter the tenor as a whole number of months'),
  credit_check: consent,
  data_processing: consent,
  terms: consent,
});
type FormValues = z.infer<typeof applicationSchema>;
type FieldName = keyof FormValues;
const FIELDS: FieldName[] = ['applicantId', 'productId', 'amount', 'tenorMonths', 'credit_check', 'data_processing', 'terms'];

// The API names a missing consent by its consent type or as `consents`.
function toFieldName(apiField: string): FieldName | null {
  if (apiField === 'consents') return 'terms';
  return (FIELDS as string[]).includes(apiField) ? (apiField as FieldName) : null;
}

const loadLists = async () => {
  const [applicants, products] = await Promise.all([
    api<ApplicantDto[]>('/applicants'),
    api<ProductDto[]>('/products'),
  ]);
  return { applicants, products };
};

function FieldMessage({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="text-sm text-red-800">
      {message}
    </p>
  ) : null;
}

export function ApplicationForm() {
  const router = useRouter();
  const { data: lists, error: loadError } = useLoad(loadLists);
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
    defaultValues: {
      applicantId: '',
      productId: '',
      amount: '',
      tenorMonths: '',
      credit_check: false,
      data_processing: false,
      terms: false,
    },
  });
  const product = lists?.products.find((p) => p.id === watch('productId'));

  async function send() {
    const v = values.current;
    if (!v) return;
    setBusy(true);
    setFormError(null);
    try {
      const created = await api<ApplicationDto>('/applications', {
        method: 'POST',
        body: JSON.stringify({
          applicantId: v.applicantId,
          productId: v.productId,
          amount: v.amount.trim(),
          tenorMonths: Number(v.tenorMonths),
          consents: CONSENT_TYPES.filter((c) => v[c]),
        }),
      });
      router.push(`/applications/${created.id}`);
    } catch (e) {
      // Field errors go beside their fields and the entered values stay; the rest is shown as one message.
      let placed = false;
      if (e instanceof ApiError) {
        for (const [field, message] of Object.entries(e.fieldErrors)) {
          const name = toFieldName(field);
          if (name) {
            setError(name, { message });
            placed = true;
          }
        }
      }
      if (!placed) setFormError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const err = (name: FieldName) => errors[name]?.message;
  const invalid = (name: FieldName) => (errors[name] ? true : undefined);

  return (
    <>
      <PageHeader title="New application" />
      {loadError && <Alert>{loadError}</Alert>}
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
              <label className="flex items-start gap-3 text-sm">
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
