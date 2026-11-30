import { Money, toMoneyString } from '@whitebank/core';
import type { ScheduleRow } from '@whitebank/contracts';

export interface BuiltSchedule {
  rows: ScheduleRow[];
  totalInterest: string;
  totalPaid: string;
}

/**
 * Reducing-balance schedule (assumption A5): monthly rate = annual / 12, level instalment rounded half-up to the
 * centavo, interest per period rounded half-up, and the last instalment is the remaining balance plus its interest
 * so the instalments sum to principal plus total interest exactly. Pure; no I/O.
 */
export function buildSchedule(principal: string, annualRate: string, tenorMonths: number): BuiltSchedule {
  const p = new Money(principal);
  const r = new Money(annualRate).div(12);
  const level = r.isZero() ? p.div(tenorMonths) : p.mul(r).div(new Money(1).minus(new Money(1).plus(r).pow(-tenorMonths)));
  const instalment = level.toDecimalPlaces(2, Money.ROUND_HALF_UP);

  const rows: ScheduleRow[] = [];
  let balance = p;
  let totalInterest = new Money(0);
  let totalPaid = new Money(0);
  for (let i = 1; i <= tenorMonths; i++) {
    const interest = balance.mul(r).toDecimalPlaces(2, Money.ROUND_HALF_UP);
    const pay = i === tenorMonths ? balance.plus(interest) : instalment;
    balance = balance.minus(pay.minus(interest));
    totalInterest = totalInterest.plus(interest);
    totalPaid = totalPaid.plus(pay);
    rows.push({
      number: i,
      instalment: toMoneyString(pay),
      interest: toMoneyString(interest),
      principal: toMoneyString(pay.minus(interest)),
      balance: toMoneyString(balance),
    });
  }
  return { rows, totalInterest: toMoneyString(totalInterest), totalPaid: toMoneyString(totalPaid) };
}
