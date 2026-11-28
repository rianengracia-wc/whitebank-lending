import type {
  ApplicantDto,
  ApplicationDto,
  ConsentType,
  DecisionDto,
  HistoryEntryDto,
  LoanDto,
  ProductDto,
} from '@whitebank/core/shared';
import { api } from './api';

/**
 * Every API call the screens make, one typed function each. Components never write an endpoint path:
 * they use the hooks in `queries.ts`, which call these. A new route also needs an entry in the proxy allow-list
 * (`app/api/bff/[...path]/route.ts`).
 */

export interface NewApplication {
  applicantId: string;
  productId: string;
  amount: string;
  tenorMonths: number;
  consents: ConsentType[];
}

/** The action routes on a case. Booking approval is the only one that sends an idempotency key. */
export type CaseActionPath = 'accept-offer' | 'booking' | 'booking/approve';

export const resources = {
  applicants: () => api<ApplicantDto[]>('/applicants'),
  products: () => api<ProductDto[]>('/products'),
  applications: () => api<ApplicationDto[]>('/applications'),
  application: (id: string) => api<ApplicationDto>(`/applications/${id}`),
  history: (id: string) => api<HistoryEntryDto[]>(`/applications/${id}/history`),
  decision: (id: string) => api<DecisionDto>(`/applications/${id}/decision`),
  loan: (id: string) => api<LoanDto>(`/applications/${id}/loan`),
  createApplication: (body: NewApplication) =>
    api<ApplicationDto>('/applications', { method: 'POST', body: JSON.stringify(body) }),
  caseAction: (id: string, path: CaseActionPath, idempotencyKey?: string) =>
    api<unknown>(`/applications/${id}/${path}`, { method: 'POST', idempotencyKey }),
};