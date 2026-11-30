import Decimal from 'decimal.js';
import { isMoneyString } from './shared/money';

/** One decimal.js class for all money: high precision, half-up rounding (assumption A5, ADR-001 R1). */
export const Money = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type MoneyValue = InstanceType<typeof Money>;

/** Parses a money string from the wire; throws on a number, extra decimals or any other format. */
export function parseMoney(value: unknown): MoneyValue {
  if (!isMoneyString(value)) throw new Error('Amount must be a decimal string with at most two decimals');
  return new Money(value);
}

/** Rounds half-up to the centavo and formats with exactly two decimals. */
export function toMoneyString(value: MoneyValue | string): string {
  return new Money(value).toDecimalPlaces(2, Money.ROUND_HALF_UP).toFixed(2);
}
