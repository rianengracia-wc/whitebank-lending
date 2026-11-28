/** Money on the wire is a decimal string with at most two decimals, never a JSON number (ADR-001 R1). */
export const MONEY_PATTERN = /^\d{1,16}(\.\d{1,2})?$/;

export function isMoneyString(value: unknown): value is string {
  return typeof value === 'string' && MONEY_PATTERN.test(value);
}

/** "150000" and "150000.5" become "150000.00" and "150000.50" using string operations only. */
export function normalizeMoney(value: string): string {
  if (!isMoneyString(value)) throw new Error('Not a money string');
  const [whole, cents = ''] = value.split('.');
  return `${whole}.${cents.padEnd(2, '0')}`;
}

/** For display only: "150000.00" becomes "PHP 150,000.00". No arithmetic is done on the value. */
export function formatPeso(value: string): string {
  const [whole, cents] = normalizeMoney(value).split('.');
  return `PHP ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${cents}`;
}
