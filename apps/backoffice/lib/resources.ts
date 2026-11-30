import type {
  ApplicationStatus,
  Paged,
  DocumentContentDto,
  DocumentType,
  DocumentVersionDto,
  DocumentsViewDto,
  ReviewDecision,
  ApplicantDto,
  BookedLoanListDto,
  CollectionCaseDetailDto,
  MarkedInstallmentDto,
  MarkMissedInstallmentBody,
  CollectionQueueDto,
  CollectionsOverviewDto,
  FeedLoadResultDto,
  LogContactBody,
  ApplicationDto,
  BookingFailedRowDto,
  BookingReconciliationDto,
  ComplianceDetailDto,
  ComplianceRowDto,
  ConsentRecordsDto,
  ConsentsDto,
  ConsentType,
  DecisionDto,
  CollectionsPerformanceDto,
  DecisionMixReportDto,
  FunnelReportDto,
  TurnaroundReportDto,
  OverrideReasonDto,
  QueueRowDto,
  RecommendationDecision,
  RecommendationDto,
  TenantSettingsDto,
  HolidayCalendarDto,
  HistoryEntryDto,
  LoanDto,
  ProductDto,
  ApproverDto,
  RuleSetChangeLogDto,
  RuleSetDetailDto,
  RuleSetTestRunDto,
  RuleSetVersionDto,
} from '@whitebank/core/shared';
import { api, apiPage } from './api';
import { pagingQuery, type PagingState } from './shared/paging';

/** A path with the window after its own filters: `?a=1` becomes `?a=1&limit=25&offset=0` (the order mockApi and the tests rely on). */
const withWindow = (path: string, paging: PagingState) => `${path}${path.includes('?') ? '&' : '?'}${pagingQuery(paging)}`;

/** One page of an array list; with no `X-Total-Count` the page is taken to be the whole list (AC-S14A-12). */
async function pageOf<T>(path: string, paging: PagingState): Promise<Paged<T>> {
  const { body, total } = await apiPage<T[]>(withWindow(path, paging));
  return { rows: body, total: total ?? body.length };
}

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

export interface NewRecommendation {
  decision: RecommendationDecision;
  amount?: string;
  tenorMonths?: number;
  reasonCode: string;
  rationale: string;
}

export interface NewDocument {
  documentType: DocumentType;
  fileName: string;
  /** The file as base64 text; the staff proxy forwards text only. */
  contentBase64: string;
}

export interface NewDocumentReview {
  decision: ReviewDecision;
  reason?: string;
}

export interface NewDecline {
  reasonCode: string;
  rationale: string;
}

/** The action routes on a case. Booking approval is the only one that sends an idempotency key. */
export type CaseActionPath = 'accept-offer' | 'booking' | 'booking/approve';

/** Withdraw (the borrower asked to stop) or cancel (the bank stopped) an open case; the reason goes to the history. */
export type CloseKind = 'withdraw' | 'cancel';
export type RuleSetVerb = 'submit' | 'approve' | 'reject' | 'rollback';

export const resources = {
  applicationsPage: ({ status, ...paging }: PagingState & { status?: ApplicationStatus }) => pageOf<ApplicationDto>(`/applications${status ? `?status=${encodeURIComponent(status)}` : ''}`, paging),
  referralQueuePage: (paging: PagingState) => pageOf<QueueRowDto>('/queues/referral', paging),
  approvalQueuePage: (paging: PagingState) => pageOf<QueueRowDto>('/queues/approval', paging),
  bookingFailedQueuePage: (paging: PagingState) => pageOf<BookingFailedRowDto>('/queues/booking-failed', paging),
  complianceQueuePage: (paging: PagingState) => pageOf<ComplianceRowDto>('/queues/compliance', paging),
  ruleSetChangeLogPage: (paging: PagingState) => pageOf<RuleSetChangeLogDto>('/rulesets/change-log?order=desc', paging),
  /** `query` is the ready filter string (`?status=..`) or empty; the body keeps its own `total`, which the header overrides when sent. */
  consentRecordsPage: async (query: string, paging: PagingState): Promise<ConsentRecordsDto> => {
    const { body, total } = await apiPage<ConsentRecordsDto>(withWindow(`/consent-records${query}`, paging));
    return { ...body, total: total ?? body.total };
  },
  collectionsQueuePage: async (bucket: string | undefined, paging: PagingState): Promise<CollectionQueueDto & { total: number }> => {
    const { body, total } = await apiPage<CollectionQueueDto>(withWindow(`/collections/queue${bucket ? `?bucket=${encodeURIComponent(bucket)}` : ''}`, paging));
    return { ...body, total: total ?? body.items.length };
  },
  bookedLoansPage: async (paging: PagingState): Promise<BookedLoanListDto & { total: number }> => {
    const { body, total } = await apiPage<BookedLoanListDto>(withWindow('/dev/booked-loans', paging));
    return { ...body, total: total ?? body.items.length };
  },
  ruleSets: () => api<RuleSetVersionDto[]>('/rulesets'),
  ruleSet: (id: string) => api<RuleSetDetailDto>(`/rulesets/${id}`),
  ruleSetApprovers: () => api<ApproverDto[]>('/rulesets/approvers'),
  ruleSetChangeLog: () => api<RuleSetChangeLogDto[]>('/rulesets/change-log'),
  createRuleSetDraft: () => api<RuleSetVersionDto>('/rulesets', { method: 'POST', body: '{}' }),
  editRuleSet: (id: string, body: unknown) => api<RuleSetVersionDto>(`/rulesets/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  runRuleSetTest: (id: string) => api<RuleSetTestRunDto>(`/rulesets/${id}/test-run`, { method: 'POST' }),
  ruleSetAction: (id: string, verb: RuleSetVerb, body?: unknown) =>
    api<RuleSetVersionDto>(`/rulesets/${id}/${verb}`, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) }),
  applicants: () => api<ApplicantDto[]>('/applicants'),
  products: () => api<ProductDto[]>('/products'),
  applications: () => api<ApplicationDto[]>('/applications'),
  application: (id: string) => api<ApplicationDto>(`/applications/${id}`),
  history: (id: string) => api<HistoryEntryDto[]>(`/applications/${id}/history`),
  decision: (id: string) => api<DecisionDto>(`/applications/${id}/decision`),
  loan: (id: string) => api<LoanDto>(`/applications/${id}/loan`),
  createApplication: (body: NewApplication) =>
    api<ApplicationDto>('/applications', { method: 'POST', body: JSON.stringify(body) }),
  referralQueue: () => api<QueueRowDto[]>('/queues/referral'),
  approvalQueue: () => api<QueueRowDto[]>('/queues/approval'),
  recommendation: (id: string) => api<RecommendationDto | null>(`/applications/${id}/recommendation`),
  overrideReasons: () => api<OverrideReasonDto[]>('/override-reasons'),
  recommend: (id: string, body: NewRecommendation) =>
    api<RecommendationDto>(`/applications/${id}/recommendation`, { method: 'POST', body: JSON.stringify(body) }),
  approve: (id: string) => api<ApplicationDto>(`/applications/${id}/approval`, { method: 'POST' }),
  decline: (id: string, body: NewDecline) =>
    api<ApplicationDto>(`/applications/${id}/decline`, { method: 'POST', body: JSON.stringify(body) }),
  bookingFailedQueue: () => api<BookingFailedRowDto[]>('/queues/booking-failed'),
  bookingReconciliation: () => api<BookingReconciliationDto>('/queues/booking-reconciliation'),
  complianceQueue: () => api<ComplianceRowDto[]>('/queues/compliance'),
  funnelReport: (range = '') => api<FunnelReportDto>(`/reports/funnel${range}`),
  turnaroundReport: (range = '') => api<TurnaroundReportDto>(`/reports/turnaround${range}`),
  decisionMixReport: (range = '') => api<DecisionMixReportDto>(`/reports/decision-mix${range}`),
  collectionsPerformanceReport: (range = '') => api<CollectionsPerformanceDto>(`/reports/collections-performance${range}`),
  complianceDetail: (id: string) => api<ComplianceDetailDto>(`/applications/${id}/compliance`),
  /** Loan ops retries a Booking failed application; the API reuses the stored idempotency key. */
  retryBooking: (id: string) => api<LoanDto>(`/applications/${id}/booking/retry`, { method: 'POST' }),
  // S8a collections (simulated data): the Collections role only; the API enforces it.
  collectionsOverview: () => api<CollectionsOverviewDto>('/collections/overview'),
  collectionsQueue: (bucket?: string) => api<CollectionQueueDto>(`/collections/queue${bucket ? `?bucket=${encodeURIComponent(bucket)}` : ''}`),
  collectionCase: (id: string) => api<CollectionCaseDetailDto>(`/collections/cases/${id}`),
  loadCollectionsFeed: () => api<FeedLoadResultDto>('/collections/feed/load', { method: 'POST' }),
  // S8b demo operator (simulated): booked loans and the missed-installment mark.
  bookedLoans: () => api<BookedLoanListDto>('/dev/booked-loans'),
  markMissedInstallment: (accountNumber: string, body: MarkMissedInstallmentBody) =>
    api<MarkedInstallmentDto>(`/dev/booked-loans/${encodeURIComponent(accountNumber)}/missed-installments`, { method: 'POST', body: JSON.stringify(body) }),
  logCollectionContact: (id: string, body: LogContactBody) =>
    api<CollectionCaseDetailDto>(`/collections/cases/${id}/contacts`, { method: 'POST', body: JSON.stringify(body) }),
  tenantConfig: () => api<TenantSettingsDto>('/tenant-config'),
  holidayCalendar: () => api<HolidayCalendarDto>('/holiday-calendar'),
  closeCase: (id: string, kind: CloseKind, reason: string) =>
    api<ApplicationDto>(`/applications/${id}/${kind}`, { method: 'POST', body: JSON.stringify({ reason }) }),
  consents: (id: string) => api<ConsentsDto>(`/applications/${id}/consents`),
  grantConsent: (id: string, type: string) => api<ConsentsDto>(`/applications/${id}/consents/${type}/grant`, { method: 'POST' }),
  revokeConsent: (id: string, type: string, reason: string) =>
    api<ConsentsDto>(`/applications/${id}/consents/${type}/revoke`, { method: 'POST', body: JSON.stringify({ reason }) }),
  /** Compliance only; `query` is a ready query string such as `?status=revoked`, or empty. */
  consentRecords: (query = '') => api<ConsentRecordsDto>(`/consent-records${query}`),
  documents: (id: string) => api<DocumentsViewDto>(`/applications/${id}/documents`),
  uploadDocument: (id: string, body: NewDocument) =>
    api<DocumentVersionDto>(`/applications/${id}/documents`, { method: 'POST', body: JSON.stringify(body) }),
  documentContent: (id: string, versionId: string) => api<DocumentContentDto>(`/applications/${id}/documents/${versionId}/content`),
  reviewDocument: (id: string, versionId: string, body: NewDocumentReview) =>
    api<DocumentVersionDto>(`/applications/${id}/documents/${versionId}/review`, { method: 'POST', body: JSON.stringify(body) }),
  caseAction: (id: string, path: CaseActionPath, idempotencyKey?: string) =>
    api<unknown>(`/applications/${id}/${path}`, { method: 'POST', idempotencyKey }),
};