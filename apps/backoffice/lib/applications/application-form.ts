import { z } from 'zod';
import { CONSENT_TYPES, MONEY_PATTERN, type ConsentType } from '@whitebank/core/shared';
import { ApiError, errorMessage } from '../api';
import type { NewApplication } from '../resources';

/** The new-application form's rules and mapping, as pure functions: tested without rendering the form. */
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
export type FormValues = z.infer<typeof applicationSchema>;
export type FieldName = keyof FormValues;
export const FIELDS: FieldName[] = ['applicantId', 'productId', 'amount', 'tenorMonths', 'credit_check', 'data_processing', 'terms'];

// The API names a missing consent by its consent type or as `consents`.
export function toFieldName(apiField: string): FieldName | null {
  if (apiField === 'consents') return 'terms';
  return (FIELDS as string[]).includes(apiField) ? (apiField as FieldName) : null;
}

export const EMPTY_FORM: FormValues = {
  applicantId: '',
  productId: '',
  amount: '',
  tenorMonths: '',
  credit_check: false,
  data_processing: false,
  terms: false,
};

/** The request body for the API from the validated form values. Money stays a string. */
export function toNewApplication(v: FormValues): NewApplication {
  return {
    applicantId: v.applicantId,
    productId: v.productId,
    amount: v.amount.trim(),
    tenorMonths: Number(v.tenorMonths),
    consents: CONSENT_TYPES.filter((c) => v[c]),
  };
}

/** Field errors go beside their fields; anything that names no field is one message for the whole form. */
export function placeApiError(e: unknown): { fields: [FieldName, string][]; message: string | null } {
  const fields: [FieldName, string][] = [];
  if (e instanceof ApiError) {
    for (const [field, message] of Object.entries(e.fieldErrors)) {
      const name = toFieldName(field);
      if (name) fields.push([name, message]);
    }
  }
  return { fields, message: fields.length ? null : errorMessage(e) };
}