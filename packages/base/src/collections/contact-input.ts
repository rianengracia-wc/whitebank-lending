import {
  CONTACT_CHANNELS,
  CONTACT_OUTCOMES,
  NOTE_MAX,
  compareMoney,
  ValidationFailedException,
  isMoneyString,
  normalizeMoney,
  type ContactChannel,
  type ContactOutcome,
  type FieldError,
  type LogContactBody,
} from '@whitebank/core';

export interface ContactInput {
  channel: ContactChannel;
  outcome: ContactOutcome;
  note: string | null;
  promise: { amount: string; dueDate: string } | null;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export function isIsoDate(v: unknown): v is string {
  if (typeof v !== 'string' || !DATE.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** Shape checks only (AC-S8A-09, AC-S8A-11); limits that need the case or the configuration are checked in the service. */
export function parseContactInput(body: LogContactBody | undefined): ContactInput {
  const b = body ?? {};
  const errors: FieldError[] = [];
  if (!(CONTACT_CHANNELS as readonly unknown[]).includes(b.channel)) errors.push({ field: 'channel', message: `must be one of: ${CONTACT_CHANNELS.join(', ')}` });
  if (!(CONTACT_OUTCOMES as readonly unknown[]).includes(b.outcome)) errors.push({ field: 'outcome', message: `must be one of: ${CONTACT_OUTCOMES.join(', ')}` });
  if (b.note !== undefined && b.note !== null && (typeof b.note !== 'string' || b.note.length > NOTE_MAX)) {
    errors.push({ field: 'note', message: `must be text of at most ${NOTE_MAX} characters` });
  }
  let promise: ContactInput['promise'] = null;
  if (b.outcome === 'promise_to_pay') {
    if (!isMoneyString(b.promiseAmount) || compareMoney(b.promiseAmount, '0.00') <= 0) {
      errors.push({ field: 'promiseAmount', message: 'must be an amount above zero as a decimal string with at most two decimals, for example "5000.00"' });
    }
    if (!isIsoDate(b.promiseDate)) errors.push({ field: 'promiseDate', message: 'must be a date as YYYY-MM-DD' });
    if (errors.length === 0) promise = { amount: normalizeMoney(b.promiseAmount as string), dueDate: b.promiseDate as string };
  } else {
    for (const f of ['promiseAmount', 'promiseDate'] as const) {
      if (b[f] !== undefined && b[f] !== null) errors.push({ field: f, message: 'only allowed when the outcome is promise_to_pay' });
    }
  }
  if (errors.length > 0) throw new ValidationFailedException(errors);
  return { channel: b.channel as ContactChannel, outcome: b.outcome as ContactOutcome, note: typeof b.note === 'string' && b.note !== '' ? b.note : null, promise };
}
