import { CASE_ROLES, ROLES, ROLE_ACTIONS, can } from './roles';
import { APPLICATION_STATUSES, CLOSED_STATUSES, TERMINAL_STATUSES, WITHDRAWABLE_STATUSES, isOpen, isWithdrawable } from './status';

describe('roles and statuses for the referral flow', () => {
  it('only a loan officer can recommend and only an approver can decide a referral', () => {
    for (const role of ROLES) {
      expect(can(role, 'recommend')).toBe(role === 'loan_officer');
      expect(can(role, 'decide_referral')).toBe(role === 'approver');
    }
  });

  it('each queue belongs to one role', () => {
    expect(ROLES.filter((r) => can(r, 'view_referral_queue'))).toEqual(['loan_officer']);
    expect(ROLES.filter((r) => can(r, 'view_approval_queue'))).toEqual(['approver']);
  });

  it('nobody but the supervisor can approve a booking, and the approver cannot book', () => {
    expect(ROLES.filter((r) => can(r, 'approve_booking'))).toEqual(['loan_ops_supervisor']);
    expect(ROLE_ACTIONS.approver).not.toContain('prepare_booking');
  });

  it('AC-F2-07 only the loan officer sees every application; the approver is limited by the recommendation rule', () => {
    expect(ROLES.filter((r) => can(r, 'view_all_applications'))).toEqual(['loan_officer']);
  });

  it('the new statuses exist, and Escalated stays open while Declined and Booked close a case', () => {
    expect(APPLICATION_STATUSES).toEqual(expect.arrayContaining(['Referred', 'Recommended', 'Approved', 'Escalated']));
    expect(isOpen('Escalated')).toBe(true);
    expect(CLOSED_STATUSES).toEqual(['Declined', 'Booked', 'Withdrawn', 'Cancelled', 'Expired']);
  });
});
describe('S2b closure', () => {
  it('AC-S2B-06 only the loan officer can close a case', () => {
    expect(ROLES.filter((r) => can(r, 'close_case'))).toEqual(['loan_officer']);
  });

  it('AC-S2B-03/04 the withdrawable statuses are the open pre-booking ones, and terminal ones free the duplicate check', () => {
    expect(WITHDRAWABLE_STATUSES).toEqual(['Auto-approved', 'Referred', 'Recommended', 'Approved', 'Escalated', 'Offer accepted', 'Pending booking approval']);
    for (const s of ['Submitted', 'Booking failed', 'Booked', 'Declined', ...TERMINAL_STATUSES] as const) expect(isWithdrawable(s)).toBe(false);
    for (const s of TERMINAL_STATUSES) expect(isOpen(s)).toBe(false);
    expect(isOpen('Escalated')).toBe(true);
  });
});

describe('S3 roles and actions', () => {
  it('AC-S3-21 only loan ops retries a booking; the supervisor reads the exception queue but cannot retry (A41)', () => {
    expect(ROLES.filter((r) => can(r, 'retry_booking'))).toEqual(['loan_ops']);
    expect(ROLES.filter((r) => can(r, 'view_booking_failed_queue')).sort()).toEqual(['loan_ops', 'loan_ops_supervisor']);
  });

  it('AC-S3-24 only the demo operator controls the simulators; Compliance is read-only', () => {
    expect(ROLES.filter((r) => can(r, 'control_simulators'))).toEqual(['demo_operator']);
    expect(ROLE_ACTIONS.compliance).toEqual(['view_compliance_queue', 'view_compliance_detail']);
  });

  it('the demo operator has no case access', () => {
    expect(CASE_ROLES).not.toContain('demo_operator');
    expect(CASE_ROLES).toContain('compliance');
  });
});

describe('S10a reports', () => {
  it('AC-RPT-09 only the loan ops supervisor can view the reports', () => {
    expect(ROLES.filter((r) => can(r, 'view_reports'))).toEqual(['loan_ops_supervisor']);
  });
});

describe('Booking failed status', () => {
  it('stays open and loan ops can see it with the accepted cases', () => {
    expect(isOpen('Booking failed')).toBe(true);
    expect(APPLICATION_STATUSES).toContain('Booking failed');
  });
});

describe('S8a Collections role', () => {
  it('AC-S8A-18 only Collections works the collector queue, and it has no case access', () => {
    expect(ROLES.filter((r) => can(r, 'work_collections'))).toEqual(['collections']);
    expect(ROLE_ACTIONS.collections).toEqual(['work_collections']);
    expect(CASE_ROLES).not.toContain('collections');
  });

  it('AC-S8A-19 no existing role holds the collections action (other slices add their own actions, so the table is not frozen here)', () => {
    for (const role of ROLES.filter((r) => r !== 'collections')) expect(ROLE_ACTIONS[role]).not.toContain('work_collections');
    // The four roles of F1 and F2 keep the actions they had before S8a.
    expect(ROLE_ACTIONS.loan_officer).toEqual(expect.arrayContaining(['create_application', 'accept_offer', 'view_all_applications', 'recommend', 'view_referral_queue']));
    expect(ROLE_ACTIONS.approver).toEqual(expect.arrayContaining(['view_recommended_applications', 'decide_referral', 'view_approval_queue']));
    expect(ROLE_ACTIONS.loan_ops).toEqual(expect.arrayContaining(['prepare_booking', 'view_accepted_applications', 'retry_booking', 'view_booking_failed_queue']));
    expect(ROLE_ACTIONS.loan_ops_supervisor).toEqual(expect.arrayContaining(['approve_booking', 'view_accepted_applications', 'view_booking_failed_queue', 'view_reports']));
    expect(ROLE_ACTIONS.loan_ops_supervisor).not.toContain('prepare_booking'); // loan ops prepares, the supervisor approves (A-S15A-1)
  });
});
