import { ROLES, ROLE_ACTIONS, can } from './roles';
import { APPLICATION_STATUSES, CLOSED_STATUSES, isOpen } from './status';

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
    expect(CLOSED_STATUSES).toEqual(['Declined', 'Booked']);
  });
});