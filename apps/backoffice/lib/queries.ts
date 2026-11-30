'use client';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApplicationStatus, LogContactBody, MarkMissedInstallmentBody } from '@whitebank/core/shared';
import type { PagingState } from './shared/paging';
import { resources, type CaseActionPath, type CloseKind, type NewApplication, type NewDecline, type NewDocument, type NewDocumentReview, type NewRecommendation, type RuleSetVerb } from './resources';

/** Cache keys. A case lives under its application, so invalidating `applications` refreshes the list and every open case. */
export const keys = {
  /** Paged lists keep their old root so the existing invalidations refresh every cached page (S14a). */
  applicationsPage: (status: string | undefined, p: PagingState) => ['applications', 'list', status ?? 'all', p.size, p.page] as const,
  referralQueuePage: (p: PagingState) => ['queues', 'referral', p.size, p.page] as const,
  approvalQueuePage: (p: PagingState) => ['queues', 'approval', p.size, p.page] as const,
  bookingFailedQueuePage: (p: PagingState) => ['queues', 'booking-failed', p.size, p.page] as const,
  complianceQueuePage: (p: PagingState) => ['queues', 'compliance', p.size, p.page] as const,
  consentRecordsPage: (query: string, p: PagingState) => ['consent-records', query, p.size, p.page] as const,
  collectionsQueuePage: (bucket: string | undefined, p: PagingState) => ['collections', 'queue', bucket ?? 'all', p.size, p.page] as const,
  ruleSetChangeLogPage: (p: PagingState) => ['rulesets', 'change-log', 'page', p.size, p.page] as const,
  bookedLoansPage: (p: PagingState) => ['booked-loans', p.size, p.page] as const,
  applications: ['applications'] as const,
  referralQueue: ['queues', 'referral'] as const,
  approvalQueue: ['queues', 'approval'] as const,
  bookingFailedQueue: ['queues', 'booking-failed'] as const,
  bookingReconciliation: ['queues', 'booking-reconciliation'] as const,
  complianceQueue: ['queues', 'compliance'] as const,
  complianceDetail: (id: string) => ['applications', id, 'compliance'] as const,
  funnelReport: (range: string) => ['reports', 'funnel', range] as const,
  turnaroundReport: (range: string) => ['reports', 'turnaround', range] as const,
  decisionMixReport: (range: string) => ['reports', 'decision-mix', range] as const,
  bookedLoans: ['booked-loans'] as const,
  collectionsPerformanceReport: (range: string) => ['reports', 'collections-performance', range] as const,
  collections: ['collections'] as const,
  collectionsOverview: ['collections', 'overview'] as const,
  collectionsQueue: (bucket?: string) => ['collections', 'queue', bucket ?? 'all'] as const,
  collectionCase: (id: string) => ['collections', 'case', id] as const,
  overrideReasons: ['override-reasons'] as const,
  holidayCalendar: ['holiday-calendar'] as const,
  case: (id: string) => ['applications', id, 'case'] as const,
  consents: (id: string) => ['applications', id, 'consents'] as const,
  consentRecords: (query: string) => ['consent-records', query] as const,
  documents: (id: string) => ['applications', id, 'documents'] as const,
  formLists: ['form-lists'] as const,
  ruleSets: ['rulesets'] as const,
  ruleSet: (id: string) => ['rulesets', id] as const,
  ruleSetApprovers: ['rulesets', 'approvers'] as const,
  ruleSetChangeLog: ['rulesets', 'change-log'] as const,
};

/** The tenant holiday calendar for the SLA timers. A failure is ignored by the callers: they fall back to the clock time, with no alert (AC-HOL-13). */
export function useHolidayCalendar() {
  return useQuery({ queryKey: keys.holidayCalendar, queryFn: resources.holidayCalendar, staleTime: 3_600_000, retry: 1 });
}

/** One page of a list; the previous page stays on screen while the next one loads (S14a). */
const keep = { placeholderData: keepPreviousData } as const;

export function useApplicationsPage(args: PagingState & { status?: ApplicationStatus }) {
  const { status, ...paging } = args;
  return useQuery({ queryKey: keys.applicationsPage(status, paging), queryFn: () => resources.applicationsPage(args), ...keep });
}
export function useReferralQueuePage(p: PagingState) {
  return useQuery({ queryKey: keys.referralQueuePage(p), queryFn: () => resources.referralQueuePage(p), ...keep });
}
export function useApprovalQueuePage(p: PagingState) {
  return useQuery({ queryKey: keys.approvalQueuePage(p), queryFn: () => resources.approvalQueuePage(p), ...keep });
}
export function useBookingFailedQueuePage(p: PagingState) {
  return useQuery({ queryKey: keys.bookingFailedQueuePage(p), queryFn: () => resources.bookingFailedQueuePage(p), ...keep });
}
export function useComplianceQueuePage(p: PagingState) {
  return useQuery({ queryKey: keys.complianceQueuePage(p), queryFn: () => resources.complianceQueuePage(p), ...keep });
}
/** `query` is the ready filter string of `recordsQuery`, or empty. */
export function useConsentRecordsPage(query: string, p: PagingState) {
  return useQuery({ queryKey: keys.consentRecordsPage(query, p), queryFn: () => resources.consentRecordsPage(query, p), ...keep });
}
export function useCollectionsQueuePage(bucket: string | undefined, p: PagingState) {
  return useQuery({ queryKey: keys.collectionsQueuePage(bucket, p), queryFn: () => resources.collectionsQueuePage(bucket, p), ...keep });
}
export function useRuleSetChangeLogPage(p: PagingState) {
  return useQuery({ queryKey: keys.ruleSetChangeLogPage(p), queryFn: () => resources.ruleSetChangeLogPage(p), ...keep });
}
export function useBookedLoansPage(p: PagingState) {
  return useQuery({ queryKey: keys.bookedLoansPage(p), queryFn: () => resources.bookedLoansPage(p), ...keep });
}

export function useApplications() {
  return useQuery({ queryKey: keys.applications, queryFn: resources.applications });
}

/** One case: the application, its history and decision, and the loan once it is booked. History and decision may fail without blanking the page. */
export function useCase(id: string) {
  return useQuery({
    queryKey: keys.case(id),
    queryFn: async () => {
      const [application, history, decision] = await Promise.all([
        resources.application(id),
        resources.history(id).catch(() => null),
        resources.decision(id).catch(() => null),
      ]);
      const loan = application.status === 'Booked' ? await resources.loan(id).catch(() => null) : null;
      return { application, history, decision, loan };
    },
  });
}

export function useFormLists() {
  return useQuery({
    queryKey: keys.formLists,
    queryFn: async () => {
      const [applicants, products] = await Promise.all([resources.applicants(), resources.products()]);
      return { applicants, products };
    },
  });
}

export function useCreateApplication() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: NewApplication) => resources.createApplication(body),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.applications }),
  });
}

/** Accept the offer, prepare a booking or approve it; the list, the queue and the case all refresh afterwards. */
export function useCaseAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; path: CaseActionPath; idempotencyKey?: string }) =>
      resources.caseAction(v.id, v.path, v.idempotencyKey),
    onSuccess: () => Promise.all([client.invalidateQueries({ queryKey: keys.applications }), client.invalidateQueries({ queryKey: ['queues'] })]),
  });
}
/** Withdraw or cancel a case; the list, the queues and the case all refresh afterwards. */
export function useCaseClosure() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; kind: CloseKind; reason: string }) => resources.closeCase(v.id, v.kind, v.reason),
    onSuccess: () => Promise.all([client.invalidateQueries({ queryKey: keys.applications }), client.invalidateQueries({ queryKey: ['queues'] })]),
    // A refusal (the case was closed by someone else) must show the true status behind the message.
    onError: () => client.invalidateQueries({ queryKey: keys.applications }),
  });
}
export function useReferralQueue() {
  return useQuery({ queryKey: keys.referralQueue, queryFn: resources.referralQueue });
}

export function useBookingFailedQueue() {
  return useQuery({ queryKey: keys.bookingFailedQueue, queryFn: resources.bookingFailedQueue });
}

export function useBookingReconciliation() {
  return useQuery({ queryKey: keys.bookingReconciliation, queryFn: resources.bookingReconciliation });
}

/** `range` is a ready query string such as `?from=2026-11-01&to=2026-11-30`, or empty for all time. */
export function useFunnelReport(range: string) {
  return useQuery({ queryKey: keys.funnelReport(range), queryFn: () => resources.funnelReport(range) });
}

export function useTurnaroundReport(range: string) {
  return useQuery({ queryKey: keys.turnaroundReport(range), queryFn: () => resources.turnaroundReport(range) });
}

export function useDecisionMixReport(range: string) {
  return useQuery({ queryKey: keys.decisionMixReport(range), queryFn: () => resources.decisionMixReport(range) });
}

export function useCollectionsPerformanceReport(range: string) {
  return useQuery({ queryKey: keys.collectionsPerformanceReport(range), queryFn: () => resources.collectionsPerformanceReport(range) });
}

export function useComplianceQueue() {
  return useQuery({ queryKey: keys.complianceQueue, queryFn: resources.complianceQueue });
}

/** The sanctions detail; the API serves it to Compliance only, so another role passes `enabled: false`. */
export function useComplianceDetail(id: string, enabled = true) {
  return useQuery({ queryKey: keys.complianceDetail(id), queryFn: () => resources.complianceDetail(id), enabled });
}

/** Retries a Booking failed application; the queue and every case refresh whatever the result (a failed retry changes the attempts). */
export function useRetryBooking() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => resources.retryBooking(id),
    onSettled: () => Promise.all([client.invalidateQueries({ queryKey: keys.applications }), client.invalidateQueries({ queryKey: ['queues'] })]),
  });
}

export function useApprovalQueue() {
  return useQuery({ queryKey: keys.approvalQueue, queryFn: resources.approvalQueue });
}

/** The API serves the reasons to the officer and the approver only, so a screen for another role passes `enabled: false`. */
export function useOverrideReasons(enabled = true) {
  return useQuery({ queryKey: keys.overrideReasons, queryFn: resources.overrideReasons, staleTime: 5 * 60_000, enabled });
}

/** Records the recommendation; the queues and every case refresh afterwards. */
export function useRecommend() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; body: NewRecommendation }) => resources.recommend(v.id, v.body),
    onSuccess: () => Promise.all([client.invalidateQueries({ queryKey: keys.applications }), client.invalidateQueries({ queryKey: ['queues'] })]),
  });
}

/** Approve (within her limit) or decline; an approval above the limit is refused with 403 and the case becomes Escalated, so the same refresh applies. */
export function useDecide() {
  const client = useQueryClient();
  const refresh = () => Promise.all([client.invalidateQueries({ queryKey: keys.applications }), client.invalidateQueries({ queryKey: ['queues'] })]);
  return useMutation({
    mutationFn: (v: { id: string; decline?: NewDecline }) => (v.decline ? resources.decline(v.id, v.decline) : resources.approve(v.id)),
    onSettled: refresh,
  });
}

/** The five consents of a case with their trail and the actions a revocation blocks. */
export function useConsents(id: string) {
  return useQuery({ queryKey: keys.consents(id), queryFn: () => resources.consents(id) });
}

/** Grant, re-grant or revoke a consent. A revocation changes what the case may do next, so the cases, the queues and the records refresh. */
export function useConsentChange() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; type: string; revokeReason?: string }) =>
      v.revokeReason === undefined ? resources.grantConsent(v.id, v.type) : resources.revokeConsent(v.id, v.type, v.revokeReason),
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: keys.applications }),
        client.invalidateQueries({ queryKey: ['queues'] }),
        client.invalidateQueries({ queryKey: ['consent-records'] }),
      ]),
  });
}

/** Compliance only: consent records across cases. `query` is a ready query string, or empty. */
export function useConsentRecords(query: string) {
  return useQuery({ queryKey: keys.consentRecords(query), queryFn: () => resources.consentRecords(query) });
}

/** The checklist and versions of one case; fetched only while the Documents panel is open (`enabled`). */
export function useDocuments(id: string, enabled: boolean) {
  return useQuery({ queryKey: keys.documents(id), queryFn: () => resources.documents(id), enabled });
}

/** An upload or a review changes the documents and writes a history entry, so the case refreshes too. */
export function useUploadDocument(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: NewDocument) => resources.uploadDocument(id, body),
    onSettled: () => Promise.all([client.invalidateQueries({ queryKey: keys.documents(id) }), client.invalidateQueries({ queryKey: keys.case(id) })]),
  });
}

export function useReviewDocument(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: { versionId: string; body: NewDocumentReview }) => resources.reviewDocument(id, v.versionId, v.body),
    onSettled: () => Promise.all([client.invalidateQueries({ queryKey: keys.documents(id) }), client.invalidateQueries({ queryKey: keys.case(id) })]),
  });
}

/** A download is a one-off read, not cached state. */
export function useDocumentContent(id: string) {
  return useMutation({ mutationFn: (versionId: string) => resources.documentContent(id, versionId) });
}

export function useRuleSets() {
  return useQuery({ queryKey: keys.ruleSets, queryFn: resources.ruleSets });
}

/** One version with its diff against the Published one; a version is read only when its panel is open. */
export function useRuleSet(id: string | null) {
  return useQuery({ queryKey: keys.ruleSet(id ?? ''), queryFn: () => resources.ruleSet(id as string), enabled: id !== null });
}

/** The approvers by name, for the limit list and the diff. */
export function useRuleSetApprovers() {
  return useQuery({ queryKey: keys.ruleSetApprovers, queryFn: resources.ruleSetApprovers });
}

export function useRuleSetChangeLog() {
  return useQuery({ queryKey: keys.ruleSetChangeLog, queryFn: resources.ruleSetChangeLog });
}

export function useCreateRuleSetDraft() {
  const client = useQueryClient();
  return useMutation({ mutationFn: resources.createRuleSetDraft, onSuccess: () => client.invalidateQueries({ queryKey: keys.ruleSets }) });
}

export function useEditRuleSet() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; body: unknown }) => resources.editRuleSet(v.id, v.body),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.ruleSets }),
  });
}

/** A safe read through POST: nothing is stored, so nothing is invalidated. */
export function useRunRuleSetTest() {
  return useMutation({ mutationFn: resources.runRuleSetTest });
}

/** Submit, approve, reject or roll back; every one changes the list and the diffs, so the whole rule-set cache refreshes. */
export function useRuleSetAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; verb: RuleSetVerb; body?: unknown }) => resources.ruleSetAction(v.id, v.verb, v.body),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.ruleSets }),
  });
}

export function useCollectionsOverview() {
  return useQuery({ queryKey: keys.collectionsOverview, queryFn: resources.collectionsOverview });
}

export function useCollectionsQueue(bucket?: string) {
  return useQuery({ queryKey: keys.collectionsQueue(bucket), queryFn: () => resources.collectionsQueue(bucket) });
}

export function useCollectionCase(id: string) {
  return useQuery({ queryKey: keys.collectionCase(id), queryFn: () => resources.collectionCase(id) });
}

/** Loads today's simulated feed; the overview, the queue and every open case refresh afterwards. */
export function useLoadFeed() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => resources.loadCollectionsFeed(),
    onSettled: () => client.invalidateQueries({ queryKey: keys.collections }),
  });
}

export function useBookedLoans() {
  return useQuery({ queryKey: keys.bookedLoans, queryFn: resources.bookedLoans });
}

/** Marks an installment missed; the list refreshes, and any collections data is stale until the next feed load. */
export function useMarkMissed(accountNumber: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: MarkMissedInstallmentBody) => resources.markMissedInstallment(accountNumber, body),
    onSettled: () => client.invalidateQueries({ queryKey: keys.bookedLoans }),
  });
}

/** Logs a contact (and a promise); a refusal by the contact rules comes back as the error text. */
export function useLogContact(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: LogContactBody) => resources.logCollectionContact(id, body),
    onSettled: () => client.invalidateQueries({ queryKey: keys.collections }),
  });
}
