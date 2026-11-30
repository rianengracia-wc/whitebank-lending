import type { MissedInstallment, ScheduleRow } from '@whitebank/contracts';
import { Money, ValidationFailedException, toMoneyString } from '@whitebank/core';
import type { FieldError } from '@whitebank/core';

const DAY_MS = 24 * 60 * 60 * 1000;
const asDay = (date: string): number => Date.parse(`${date}T00:00:00Z`);

export interface BookedLoanFigures {
  overdueAmount: string;
  outstandingBalance: string;
  daysPastDue: number;
}

/**
 * The feed figures of a booked loan from the core's schedule rows (S8b, A-S8b-1). Overdue is the sum of the missed amounts,
 * outstanding the balance before the earliest missed installment (the principal for installment 1), days past due runs from
 * the earliest missed due date to `asOf`, at least 1. Pure; money is decimal.js.
 */
export function bookedLoanFigures(schedule: ScheduleRow[], missed: MissedInstallment[], asOf: string): BookedLoanFigures {
  const earliest = missed.reduce((a, b) => (b.number < a.number ? b : a));
  const row = schedule.find((r) => r.number === earliest.number);
  if (!row) throw new Error(`The schedule has no installment ${earliest.number}.`);
  // The balance before installment n is its balance plus the principal it repays.
  const before = new Money(row.balance).plus(row.principal);
  const dpd = Math.round((asDay(asOf) - asDay(earliest.dueDate)) / DAY_MS);
  return {
    overdueAmount: toMoneyString(missed.reduce((sum, m) => sum.plus(m.amount), new Money(0))),
    outstandingBalance: toMoneyString(before),
    daysPastDue: Math.max(1, dpd),
  };
}

/** The mark request, validated: installment 1..tenor, days past due 1..365 (default 1). Field errors name `installment` and `daysPastDue`. */
export function parseMarkInput(body: unknown, tenorMonths: number): { installment: number; daysPastDue: number } {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const errors: FieldError[] = [];
  const { installment } = b;
  const daysPastDue = 'daysPastDue' in b && b.daysPastDue !== undefined ? b.daysPastDue : 1;
  if (!Number.isInteger(installment) || (installment as number) < 1 || (installment as number) > tenorMonths) {
    errors.push({ field: 'installment', message: `must be a whole number from 1 to ${tenorMonths}` });
  }
  if (!Number.isInteger(daysPastDue) || (daysPastDue as number) < 1 || (daysPastDue as number) > 365) {
    errors.push({ field: 'daysPastDue', message: 'must be a whole number from 1 to 365' });
  }
  if (errors.length > 0) throw new ValidationFailedException(errors);
  return { installment: installment as number, daysPastDue: daysPastDue as number };
}
