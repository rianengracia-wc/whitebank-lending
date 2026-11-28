export const ROLES = ['loan_officer', 'approver', 'loan_ops', 'loan_ops_supervisor'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  loan_officer: 'Loan officer',
  approver: 'Approver',
  loan_ops: 'Loan operations',
  loan_ops_supervisor: 'Loan operations supervisor',
};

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
] as const;
export type Action = (typeof ACTIONS)[number];

/**
 * Who may do what in S1 (ADR-003). The API enforces this; the UI only uses it to hide entries.
 * The supervisor may also prepare a booking so maker-checker can be shown with one user (assumption A27).
 */
export const ROLE_ACTIONS: Record<Role, readonly Action[]> = {
  loan_officer: ['create_application', 'accept_offer', 'view_all_applications', 'recommend', 'view_referral_queue'],
  // 'view_all_applications' stays until task 3.3 replaces it with the recommendation visibility rule (A34).
  approver: ['view_all_applications', 'view_recommended_applications', 'decide_referral', 'view_approval_queue'],
  loan_ops: ['prepare_booking', 'view_accepted_applications'],
  loan_ops_supervisor: ['prepare_booking', 'approve_booking', 'view_accepted_applications'],
};

export function can(role: Role, action: Action): boolean {
  return ROLE_ACTIONS[role].includes(action);
}
