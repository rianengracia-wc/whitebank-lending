import { describe, expect, it } from 'vitest';
import type { HistoryEntryDto } from '@whitebank/core/shared';
import { collapseAttempts, historyView } from './history-model';

const money = (v: string) => `PHP ${v}`;
const entry = (over: Partial<HistoryEntryDto>): HistoryEntryDto => ({
  id: 'h', applicationId: 'a', actorType: 'user', actorName: 'Paolo Tan', action: 'recommend', fromStatus: 'Referred', toStatus: 'Recommended',
  note: null, simulated: false, createdAt: '2026-11-28T01:00:00.000Z', ...over,
});

describe('AC-F2-21 history wording', () => {
  it('words a counter-offer recommendation with its terms, reason and rationale', () => {
    const v = historyView(entry({ note: { decision: 'counter_offer', amount: '120000.00', tenorMonths: 36, reasonCode: 'OV-INCOME', rationale: 'Stable income for years' } }), money);
    expect(v.sentence).toBe('Recommended a counter-offer of PHP 120000.00 over 36 months');
    expect(v.reason).toEqual({ code: 'OV-INCOME', rationale: 'Stable income for years' });
  });
  it('carries the amount and the limit of an escalation', () => {
    const v = historyView(entry({ action: 'escalate', actorName: 'Rina Aquino', note: { amount: '1000100.00', limit: '1000000.00' } }), money);
    expect(v.escalation).toEqual({ amount: 'PHP 1000100.00', limit: 'PHP 1000000.00' });
  });
  it('words the other steps without repeating the actor and keeps the simulated flag', () => {
    const sys = historyView(entry({ action: 'Decided: referred', actorType: 'system', actorName: 'System', fromStatus: 'Submitted', toStatus: 'Referred', simulated: true }), money);
    expect(sys.sentence).toBe('Referred for review');
    expect(sys.actor).toBe('System (simulated)');
    expect(sys.simulated).toBe(false); // the actor name already says it
    expect(historyView(entry({ action: 'Submitted', fromStatus: 'Submitted', toStatus: 'Submitted' }), money).sentence).toBe('Submitted the application');
    expect(historyView(entry({ action: 'prepare_booking', fromStatus: 'Offer accepted', toStatus: 'Pending booking approval' }), money).sentence).toBe('Prepared the booking, waiting for approval');
    expect(historyView(entry({ action: 'accept_offer', fromStatus: 'Approved', toStatus: 'Offer accepted' }), money).sentence).toBe('Marked the offer accepted');
  });
});

describe('failed booking attempts shown as one row (critique P2)', () => {
  const attempt = (id: string, n: number): HistoryEntryDto => ({
    id, applicationId: 'a1', actorType: 'user', actorName: 'Ella Reyes', action: 'Booking attempt failed', fromStatus: null, toStatus: null,
    note: { attempt: n, cause: 'timeout', outcome: 'failed' }, simulated: true, createdAt: '2026-11-29T03:25:48Z',
  });

  it('AC-S3-14 a run of failed attempts becomes one row and the stored entries are not changed', () => {
    const entries = [attempt('1', 1), attempt('2', 2), attempt('3', 3)];
    const shown = collapseAttempts(entries);
    expect(shown).toHaveLength(1);
    expect(historyView(shown[0], (v) => v).sentence).toBe('Approved the booking; the core did not confirm it (attempts 1 to 3)');
    expect(entries).toHaveLength(3);
    expect(entries[0].note).toEqual({ attempt: 1, cause: 'timeout', outcome: 'failed' });
  });

  it('a single attempt, and attempts separated by another entry, stay as they are', () => {
    expect(historyView(collapseAttempts([attempt('1', 1)])[0], (v) => v).sentence).toBe('Approved the booking; the core did not confirm it (attempt 1)');
    const other = { ...attempt('x', 1), action: 'Booking failed' };
    expect(collapseAttempts([attempt('1', 1), other, attempt('2', 2)])).toHaveLength(3);
  });
});

describe('AC-S5A-24 document history wording', () => {
  const doc = (action: string, note: Record<string, unknown>) => entry({ action, fromStatus: 'Referred', toStatus: 'Referred', simulated: true, note });
  it('words each document action with the document and version, never a file name', () => {
    expect(historyView(doc('document_uploaded', { documentType: 'valid_id', version: 2 }), money).sentence).toBe('Uploaded Valid ID, version 2');
    expect(historyView(doc('document_verified', { documentType: 'proof_of_income', version: 1 }), money).sentence).toBe('Verified Proof of income, version 1');
    expect(historyView(doc('document_rejected', { documentType: 'proof_of_income', version: 1, reason: 'The payslip is cut off' }), money).sentence).toBe(
      'Rejected Proof of income, version 1: The payslip is cut off',
    );
  });
  it('words a refused and an unfinished upload, and keeps the simulated label', () => {
    const refused = historyView(doc('document_upload_refused', { documentType: 'bank_statement' }), money);
    expect(refused.sentence).toBe('Upload of Bank statement refused: the simulated virus scan found a threat');
    expect(refused.simulated).toBe(true);
    expect(historyView(doc('document_upload_failed', { documentType: 'other' }), money).sentence).toBe(
      'Upload of Other not completed: the simulated virus scan could not be reached',
    );
  });
});

describe('AC-S5B-13 income check history', () => {
  const check = (action: string, over: Partial<HistoryEntryDto> = {}) =>
    historyView(entry({ action, actorType: 'system', actorName: 'System', fromStatus: 'Auto-approved', toStatus: 'Auto-approved', simulated: true, note: { documentType: 'proof_of_income', version: 2 }, ...over }), money);

  it('words the four checks and says when the case was referred', () => {
    expect(check('income_check_matched').sentence).toBe('The simulated OCR read the proof of income, version 2: it matches the declared income');
    expect(check('income_check_mismatch').sentence).toBe('The simulated OCR read the proof of income, version 2: it does not match the declared income');
    expect(check('income_check_mismatch', { toStatus: 'Referred' }).sentence).toBe(
      'The simulated OCR read the proof of income, version 2: it does not match the declared income, so the case was referred',
    );
    expect(check('income_check_mismatch', { fromStatus: 'Referred', toStatus: 'Referred' }).sentence).not.toContain('so the case was referred');
    expect(check('income_check_not_read').sentence).toBe('The simulated OCR read the proof of income, version 2: it could not be read');
    expect(check('income_check_unavailable').sentence).toBe('The simulated OCR was unavailable for the proof of income, version 2');
  });

  it('AC-S5B-14 names the system actor as simulated', () => {
    expect(check('income_check_matched').actor).toBe('System (simulated)');
  });
});
