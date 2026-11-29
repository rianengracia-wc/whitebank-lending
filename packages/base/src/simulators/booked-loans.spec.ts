import { ValidationFailedException } from '@whitebank/core';
import { buildSchedule } from './schedule';
import { bookedLoanFigures, parseMarkInput } from './booked-loans';

const schedule = buildSchedule('150000.00', '0.1200', 24).rows;

describe('bookedLoanFigures', () => {
  it('AC-S8B-02 one missed installment: overdue is its amount, outstanding the balance before it', () => {
    const f = bookedLoanFigures(schedule, [{ number: 5, dueDate: '2026-11-20', amount: '7061.02' }], '2026-11-30');
    expect(f).toEqual({ overdueAmount: '7061.02', outstandingBalance: schedule[3].balance, daysPastDue: 10 });
  });

  it('AC-S8B-02 two missed installments: exact decimal sum, ageing from the earliest due date', () => {
    const f = bookedLoanFigures(
      schedule,
      [
        { number: 7, dueDate: '2026-11-25', amount: '7061.02' },
        { number: 6, dueDate: '2026-10-26', amount: '7061.02' },
      ],
      '2026-11-30',
    );
    expect(f.overdueAmount).toBe('14122.04');
    expect(f.outstandingBalance).toBe(schedule[4].balance);
    expect(f.daysPastDue).toBe(35);
  });

  it('AC-S8B-02 installment 1 outstanding is the principal', () => {
    const f = bookedLoanFigures(schedule, [{ number: 1, dueDate: '2026-11-29', amount: '7061.02' }], '2026-11-30');
    expect(f.outstandingBalance).toBe('150000.00');
  });

  it('AC-S8B-02 the last installment keeps its different amount in the sum', () => {
    const f = bookedLoanFigures(
      schedule,
      [
        { number: 23, dueDate: '2026-10-01', amount: '7061.02' },
        { number: 24, dueDate: '2026-11-01', amount: '7061.03' },
      ],
      '2026-11-30',
    );
    expect(f.overdueAmount).toBe('14122.05');
    expect(f.daysPastDue).toBe(60);
  });

  it('AC-S8B-03 days past due is at least 1', () => {
    expect(bookedLoanFigures(schedule, [{ number: 2, dueDate: '2026-11-30', amount: '7061.02' }], '2026-11-30').daysPastDue).toBe(1);
  });
});

describe('parseMarkInput', () => {
  const fields = (body: unknown, tenor = 24) => {
    try {
      parseMarkInput(body, tenor);
    } catch (e) {
      return e instanceof ValidationFailedException ? e.errors.map((x) => x.field) : ['other'];
    }
    return [];
  };

  it('AC-S8B-12 accepts an installment and defaults days past due to 1', () => {
    expect(parseMarkInput({ installment: 3 }, 24)).toEqual({ installment: 3, daysPastDue: 1 });
    expect(parseMarkInput({ installment: 24, daysPastDue: 365 }, 24)).toEqual({ installment: 24, daysPastDue: 365 });
  });

  it.each([[{}], [{ installment: '3' }], [{ installment: 1.5 }], [{ installment: 0 }], [{ installment: 25 }], [undefined]])(
    'AC-S8B-12 rejects installment %j',
    (body) => expect(fields(body)).toEqual(['installment']),
  );

  it.each([[0], [366], [1.5], ['7'], [null]])('AC-S8B-12 rejects days past due %j', (d) =>
    expect(fields({ installment: 1, daysPastDue: d })).toEqual(['daysPastDue']),
  );

  it('AC-S8B-12 reports both fields together', () => {
    expect(fields({ installment: 0, daysPastDue: 0 })).toEqual(['installment', 'daysPastDue']);
  });
});
