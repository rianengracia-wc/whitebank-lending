import { Money } from '@whitebank/core';

/** A stated income within this percent of the declared income matches (S5b design decision 3). */
export const INCOME_TOLERANCE_PERCENT = 10;

const INCOME_LINE = /^MONTHLY-INCOME:[ \t]*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?[ \t]*\r?$/m;

/** The figure on the first `MONTHLY-INCOME:` line as a two-decimal string, or null when there is none. */
export function parseIncomeLine(text: string): string | null {
  const m = INCOME_LINE.exec(text);
  return m ? new Money(m[1]!.replace(/,/g, '')).plus(new Money(`0.${m[2] ?? '0'}`)).toFixed(2) : null;
}

/** difference = stated - declared (signed, 2dp); mismatch when |difference| exceeds the tolerance share of declared. */
export function compareIncome(stated: string, declared: string): { outcome: 'matches' | 'mismatch'; difference: string } {
  const s = new Money(stated);
  const d = new Money(declared);
  const diff = s.minus(d);
  const mismatch = d.lte(0) ? s.gt(0) : diff.abs().times(100).gt(d.times(INCOME_TOLERANCE_PERCENT));
  return { outcome: mismatch ? 'mismatch' : 'matches', difference: diff.toFixed(2) };
}
