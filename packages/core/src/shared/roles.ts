export const ROLES = ['loan_officer', 'approver', 'loan_ops', 'loan_ops_supervisor', 'compliance', 'demo_operator', 'credit_risk_manager', 'tenant_admin', 'collections'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  loan_officer: 'Loan officer',
  approver: 'Approver',
  loan_ops: 'Loan operations',
  loan_ops_supervisor: 'Loan operations supervisor',
  compliance: 'Compliance',
  demo_operator: 'Demo operator',
  credit_risk_manager: 'Credit risk manager',
  tenant_admin: 'Tenant administrator',
  collections: 'Collections',
};

/** Roles that may read cases (Compliance only the escalated ones, decided in the service). The demo operator, the rule-set owners and Collections have no case access (A40, S9a, S8a). */
export const CASE_ROLES: readonly Role[] = ROLES.filter((r) => r !== 'demo_operator' && r !== 'credit_risk_manager' && r !== 'tenant_admin' && r !== 'collections');

export const ACTIONS = [
  'create_application',
  'accept_offer',
  'prepare_booking',
  'approve_booking',
  'view_all_applications',
  'view_accepted_applications',
  'view_recommended_applications',
  'recommend',
  'decide_referral',
  'view_referral_queue',
  'view_approval_queue',
  'retry_booking',
  'view_booking_failed_queue',
  'view_compliance_queue',
  'view_compliance_detail',
  'control_simulators',
  'grant_consent',
  'revoke_consent',
  'view_reports',
  'close_case',
  'view_documents',
  'upload_document',
  'review_document',
  'manage_rulesets',
  'work_collections',
] as const;
export type Action = (typeof ACTIONS)[number];

/**
 * Who may do what in S1 (ADR-003). The API enforces this; the UI only uses it to hide entries.
 * Loan ops prepares a booking and the supervisor approves it; the supervisor does not prepare (A8, A-S15A-1, which supersedes A27).
 */
export const ROLE_ACTIONS: Record<Role, readonly Action[]> = {
  loan_officer: ['create_application', 'accept_offer', 'view_all_applications', 'recommend', 'view_referral_queue', 'close_case', 'grant_consent', 'revoke_consent', 'view_documents', 'upload_document', 'review_document'],
  // The approver sees only cases that have a recommendation (design D7, A34); the predicate lives in the applications service.
  approver: ['view_recommended_applications', 'decide_referral', 'view_approval_queue', 'view_documents'],
  // Only loan ops retries a failed booking; the supervisor may read the exception queue (A41).
  loan_ops: ['prepare_booking', 'view_accepted_applications', 'retry_booking', 'view_booking_failed_queue', 'view_documents'],
  loan_ops_supervisor: ['approve_booking', 'view_accepted_applications', 'view_booking_failed_queue', 'view_reports', 'view_documents'],
  // Read-only; sees only cases escalated to Compliance (A20).
  compliance: ['view_compliance_queue', 'view_compliance_detail'],
  demo_operator: ['control_simulators'],
  // Rule-set owners draft, review and publish; no case access (A-S9a-1).
  credit_risk_manager: ['manage_rulesets'],
  tenant_admin: ['manage_rulesets'],
  // S8a: works the collector queue only; no case access (CASE_ROLES leaves it out).
  collections: ['work_collections'],
};

export function can(role: Role, action: Action): boolean {
  return ROLE_ACTIONS[role].includes(action);
}
