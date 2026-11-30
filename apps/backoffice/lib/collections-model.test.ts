import { describe, expect, it } from 'vitest';
import { ApiError } from './api';
import { navItemsFor } from './nav';
import { homeFor } from './server';
import { EMPTY_CONTACT_FORM, applicationReference, contactErrorMessage, historyWords, missedInstallmentLine, sourceLabel, waitingInstallments, waitingInstallmentsNote, loadResultWords, queueHeading, toContactBody, validateContactForm, windowNote } from './collections-model';

const form = (over: Partial<typeof EMPTY_CONTACT_FORM> = {}) => ({ ...EMPTY_CONTACT_FORM, channel: 'call', outcome: 'reached', ...over });

describe('AC-S8A-09 contact form validation', () => {
  it('needs a channel and an outcome', () => {
    expect(Object.keys(validateContactForm(EMPTY_CONTACT_FORM)).sort()).toEqual(['channel', 'outcome']);
    expect(validateContactForm(form())).toEqual({});
  });

  it('limits the note to 1,000 characters', () => {
    expect(validateContactForm(form({ note: 'x'.repeat(1000) }))).toEqual({});
    expect(validateContactForm(form({ note: 'x'.repeat(1001) })).note).toMatch(/at most 1000/);
  });

  it('sends an empty note and the promise fields only when they apply', () => {
    expect(toContactBody(form({ promiseAmount: '5.00', promiseDate: '2026-12-01' }))).toEqual({ channel: 'call', outcome: 'reached' });
    expect(toContactBody(form({ note: 'spoke', outcome: 'promise_to_pay', promiseAmount: '5000.00', promiseDate: '2026-12-03' }))).toEqual({
      channel: 'call', outcome: 'promise_to_pay', note: 'spoke', promiseAmount: '5000.00', promiseDate: '2026-12-03',
    });
  });
});

describe('AC-S8A-11 promise validation', () => {
  const p = (over = {}) => form({ outcome: 'promise_to_pay', promiseAmount: '5000.00', promiseDate: '2026-12-03', ...over });
  it('accepts an amount above zero with at most two decimals and a date', () => {
    expect(validateContactForm(p())).toEqual({});
    expect(validateContactForm(p({ promiseAmount: '5000' }))).toEqual({});
  });
  it.each(['', '0.00', '5000.123', 'abc', '-5.00'])('refuses the amount %j', (promiseAmount) => {
    expect(validateContactForm(p({ promiseAmount })).promiseAmount).toBeTruthy();
  });
  it('needs a date', () => {
    expect(validateContactForm(p({ promiseDate: '' })).promiseDate).toBeTruthy();
  });
});

describe('AC-S8A-14 the refusal in words', () => {
  it('shows the contact-rule text from the API as it is', () => {
    const text = 'Contacts are allowed from 08:00 to 19:00 (Asia/Manila). It is 22:30 now.';
    expect(contactErrorMessage(new ApiError(422, text))).toBe(text);
    expect(contactErrorMessage(new ApiError(409, 'This case already has an open promise to pay.'))).toBe('This case already has an open promise to pay.');
  });
  it('shows the field reasons of a refused promise instead of the generic line', () => {
    const e = new ApiError(422, 'The request has invalid fields.', { promiseAmount: 'must not be above the outstanding balance of 48000.00', promiseDate: 'must be from 2026-11-30 to 2026-12-30' });
    expect(contactErrorMessage(e)).toBe('must not be above the outstanding balance of 48000.00 must be from 2026-11-30 to 2026-12-30');
    expect(contactErrorMessage(new ApiError(422, 'The request has invalid fields.'))).toBe('The request has invalid fields.');
  });
  it('says who may work cases when the API refuses the role', () => {
    expect(contactErrorMessage(new ApiError(403, 'Forbidden resource'))).toBe('Only the Collections team can work collection cases.');
  });
  it('has a plain line for anything else', () => {
    expect(contactErrorMessage(new Error('boom'))).toBe('Something went wrong. Try again.');
  });
});

describe('S8a wording', () => {
  it('AC-S8A-14 says the contact hours before the form is filled', () => {
    expect(windowNote({ start: '08:00', end: '19:00', timeZone: 'Asia/Manila' })).toBe('Contacts are allowed from 08:00 to 19:00 (Asia/Manila).');
  });

  it('words the queue, the history and a feed load', () => {
    expect(queueHeading(1)).toBe('1 open case');
    expect(queueHeading(4)).toBe('4 open cases');
    expect(historyWords({ kind: 'promise_broken' })).toMatch(/Promise broken/);
    expect(historyWords({ kind: 'something_new' })).toBe('something_new');
    expect(loadResultWords({ opened: 4, refreshed: 0, cured: 0, promisesKept: 0, promisesBroken: 0 })).toBe('Feed loaded: 4 opened, 0 refreshed, 0 cured.');
    expect(loadResultWords({ opened: 0, refreshed: 3, cured: 1, promisesKept: 1, promisesBroken: 2 })).toBe('Feed loaded: 0 opened, 3 refreshed, 1 cured, 1 promise kept, 2 promises broken.');
  });
});

describe('AC-S8B-16 booked loans on the Collections screens', () => {
  it('labels the source', () => {
    expect(sourceLabel('booked')).toBe('Booked loan');
    expect(sourceLabel('seed')).toBe('Simulated seed');
  });

  it('shows the application link to roles that open applications, text only to Collections', () => {
    expect(applicationReference('loan_officer', '0b1c2d3e-aaaa')).toEqual({ text: 'Application 0b1c2d3e', href: '/applications/0b1c2d3e-aaaa' });
    expect(applicationReference('collections', '0b1c2d3e-aaaa')).toEqual({ text: 'Application reference 0b1c2d3e (Collections cannot open applications)', href: null });
  });

  it('words a missed installment line', () => {
    expect(missedInstallmentLine({ number: 2, dueDate: '2026-10-26', amount: '5208.33' }, (m) => `PHP ${m}`)).toBe('Installment 2, due 2026-10-26, PHP 5208.33');
  });

  it('finds installments marked after the last feed load and words the wait', () => {
    const missed = [{ number: 1, dueDate: '2026-10-26', amount: '7061.02' }];
    const history = [
      { kind: 'opened', detail: { source: 'booked' } },
      { kind: 'installment_missed', detail: { installment: 3, dueDate: '2026-10-26', amount: '7061.02' } },
      { kind: 'installment_missed', detail: { installment: 1, dueDate: '2026-10-26', amount: '7061.02' } },
      { kind: 'installment_missed', detail: { installment: 2, dueDate: '2026-11-25', amount: '7061.02' } },
    ];
    expect(waitingInstallments(missed, history)).toEqual([2, 3]);
    expect(waitingInstallments(missed, [])).toEqual([]);
    expect(waitingInstallmentsNote([3])).toBe('Installment 3 was marked missed after the last feed load. It counts in these figures after the next load.');
    expect(waitingInstallmentsNote([2, 3])).toBe('Installments 2, 3 were marked missed after the last feed load. They count in these figures after the next load.');
    expect(waitingInstallmentsNote([])).toBeNull();
  });

  it('words the booked opened entry and the missed mark', () => {
    expect(historyWords({ kind: 'opened', detail: { source: 'booked' } })).toBe('Case opened from the feed (booked loan)');
    expect(historyWords({ kind: 'opened', detail: { source: 'seed' } })).toBe('Case opened from the feed');
    expect(historyWords({ kind: 'installment_missed', detail: { installment: 2 } })).toBe('Installment 2 marked missed by the demo operator');
    expect(historyWords({ kind: 'installment_missed' })).toBe('Installment marked missed by the demo operator');
  });
});

describe('AC-S8A-22 navigation follows the role', () => {
  it('only the Collections role gets the Collections entry and it lands there', () => {
    expect(navItemsFor('collections').map((i) => i.href)).toEqual(['/collections']);
    expect(homeFor('collections')).toBe('/collections');
    for (const role of ['loan_officer', 'approver', 'loan_ops', 'loan_ops_supervisor', 'compliance', 'demo_operator'] as const) {
      expect(navItemsFor(role).map((i) => i.href)).not.toContain('/collections');
    }
  });
});
