import { ReconciliationCaseInput, checkCase, retryOutcome } from './booking-reconciliation.service';

/** A consistent Booked case; each test breaks one thing. */
const good = (over: Partial<ReconciliationCaseInput> = {}): ReconciliationCaseInput => ({
  applicationId: 'a1',
  status: 'Booked',
  amount: '150000.00',
  tenorMonths: 24,
  offeredAmount: '150000.00',
  offeredTenorMonths: 24,
  request: { status: 'approved', loanAccountNumber: 'LN-1' },
  account: { accountNumber: 'LN-1', principal: '150000.00', tenorMonths: 24, totalPaid: '160000.10' },
  schedule: { rows: 24, instalmentTotal: '160000.10', principalTotal: '150000.00', lastBalance: '0.00' },
  disbursement: { amount: '150000.00', accountNumber: 'LN-1' },
  decision: { outcome: 'auto_approve', amount: '150000.00', tenorMonths: 24 },
  hasApprovedApproval: false,
  ...over,
});
const codes = (c: ReconciliationCaseInput) => checkCase(c).map((f) => f.code);

describe('checkCase (pure)', () => {
  it('a consistent case has no finding', () => expect(checkCase(good())).toEqual([]));

  it('BOOKED_NO_ACCOUNT: both sides', () => {
    expect(codes(good({ account: null, schedule: null, disbursement: null }))).toContain('BOOKED_NO_ACCOUNT');
    expect(codes(good())).not.toContain('BOOKED_NO_ACCOUNT');
  });

  it('ACCOUNT_BEFORE_BOOKED: an account while not Booked, nothing when Booked or when there is none', () => {
    const failed = good({ status: 'Booking failed', request: { status: 'failed', loanAccountNumber: null }, disbursement: null });
    expect(codes(failed)).toContain('ACCOUNT_BEFORE_BOOKED');
    expect(codes(good({ status: 'Booking failed', request: { status: 'failed', loanAccountNumber: null }, account: null, schedule: null, disbursement: null }))).toEqual([]);
    expect(codes(good())).not.toContain('ACCOUNT_BEFORE_BOOKED');
  });

  it('TERMS_MISMATCH: compares with the offered terms, with expected and found; null offered terms are a finding', () => {
    const f = checkCase(good({ account: { accountNumber: 'LN-1', principal: '149999.99', tenorMonths: 24, totalPaid: '160000.10' } }));
    expect(f.find((x) => x.code === 'TERMS_MISMATCH')).toMatchObject({ expected: '150000.00', found: '149999.99' });
    expect(codes(good({ offeredTenorMonths: 36 }))).toContain('TERMS_MISMATCH');
    // a counter-offer: the request differs, the offered terms agree
    expect(codes(good({ amount: '200000.00', offeredAmount: '150000.00', decision: { outcome: 'refer', amount: '200000.00', tenorMonths: 24 }, hasApprovedApproval: true }))).toEqual([]);
    expect(codes(good({ offeredAmount: null, offeredTenorMonths: null }))).toContain('TERMS_MISMATCH');
  });

  it('SCHEDULE_MISMATCH: one centavo, row count, principal, last balance and a missing schedule', () => {
    const sched = (o: object) => good({ schedule: { rows: 24, instalmentTotal: '160000.10', principalTotal: '150000.00', lastBalance: '0.00', ...o } });
    expect(codes(sched({ instalmentTotal: '160000.09' }))).toContain('SCHEDULE_MISMATCH');
    expect(codes(sched({ instalmentTotal: '160000.1' }))).toEqual([]); // same value, other spelling: exact decimal compare
    expect(codes(sched({ rows: 23 }))).toContain('SCHEDULE_MISMATCH');
    expect(codes(sched({ principalTotal: '149999.99' }))).toContain('SCHEDULE_MISMATCH');
    expect(codes(sched({ lastBalance: '0.01' }))).toContain('SCHEDULE_MISMATCH');
    expect(codes(good({ schedule: null }))).toContain('SCHEDULE_MISMATCH');
  });

  it('SCHEDULE_MISMATCH: a decimal that floats would get wrong is exact', () => {
    const c = good({
      account: { accountNumber: 'LN-1', principal: '99999.99', tenorMonths: 37, totalPaid: '0.30' },
      offeredAmount: '99999.99', offeredTenorMonths: 37, amount: '99999.99', tenorMonths: 37,
      schedule: { rows: 37, instalmentTotal: '0.30', principalTotal: '99999.99', lastBalance: '0.00' },
      decision: { outcome: 'auto_approve', amount: '99999.99', tenorMonths: 37 },
      disbursement: { amount: '99999.99', accountNumber: 'LN-1' },
    });
    expect(checkCase(c)).toEqual([]);
  });

  it('DISBURSEMENT_MISMATCH: missing, amount and account number', () => {
    expect(codes(good({ disbursement: null }))).toContain('DISBURSEMENT_MISMATCH');
    expect(codes(good({ disbursement: { amount: '149999.99', accountNumber: 'LN-1' } }))).toContain('DISBURSEMENT_MISMATCH');
    expect(codes(good({ disbursement: { amount: '150000.00', accountNumber: 'LN-2' } }))).toContain('DISBURSEMENT_MISMATCH');
  });

  it('BOOKING_REQUEST_MISMATCH: status per case status and the account number', () => {
    expect(codes(good({ request: { status: 'pending', loanAccountNumber: null } }))).toContain('BOOKING_REQUEST_MISMATCH');
    expect(codes(good({ request: null }))).toContain('BOOKING_REQUEST_MISMATCH');
    expect(codes(good({ request: { status: 'approved', loanAccountNumber: 'LN-9' } }))).toContain('BOOKING_REQUEST_MISMATCH');
    const pending = good({ status: 'Pending booking approval', account: null, schedule: null, disbursement: null });
    expect(codes({ ...pending, request: { status: 'pending', loanAccountNumber: null } })).toEqual([]);
    expect(codes({ ...pending, request: { status: 'failed', loanAccountNumber: null } })).toContain('BOOKING_REQUEST_MISMATCH');
    const failed = good({ status: 'Booking failed', account: null, schedule: null, disbursement: null });
    expect(codes({ ...failed, request: { status: 'failed', loanAccountNumber: null } })).toEqual([]);
    expect(codes({ ...failed, request: { status: 'approved', loanAccountNumber: null } })).toContain('BOOKING_REQUEST_MISMATCH');
  });

  it('DECISION_MISMATCH: none, decline on Booked, amount, tenor, refer without an approval', () => {
    expect(codes(good({ decision: null }))).toContain('DECISION_MISMATCH');
    expect(codes(good({ decision: { outcome: 'decline', amount: '150000.00', tenorMonths: 24 } }))).toContain('DECISION_MISMATCH');
    expect(codes(good({ decision: { outcome: 'auto_approve', amount: '150000.01', tenorMonths: 24 } }))).toContain('DECISION_MISMATCH');
    expect(codes(good({ decision: { outcome: 'auto_approve', amount: '150000.00', tenorMonths: 36 } }))).toContain('DECISION_MISMATCH');
    expect(codes(good({ decision: { outcome: 'refer', amount: '150000.00', tenorMonths: 24 } }))).toContain('DECISION_MISMATCH');
    expect(codes(good({ decision: { outcome: 'refer', amount: '150000.00', tenorMonths: 24 }, hasApprovedApproval: true }))).toEqual([]);
  });

  it('several problems give several findings with expected and found', () => {
    const f = checkCase(good({ disbursement: null, schedule: { rows: 24, instalmentTotal: '1.00', principalTotal: '150000.00', lastBalance: '0.00' } }));
    expect(f.map((x) => x.code).sort()).toEqual(['DISBURSEMENT_MISMATCH', 'SCHEDULE_MISMATCH']);
    for (const x of f) expect(x.message && x.expected && x.found).toBeTruthy();
  });
});

describe('retryOutcome', () => {
  it('maps the status', () => {
    expect(retryOutcome('Booking failed')).toBe('still_failed');
    expect(retryOutcome('Booked')).toBe('booked_after_retry');
    expect(retryOutcome('Withdrawn')).toBe('other');
  });
});
