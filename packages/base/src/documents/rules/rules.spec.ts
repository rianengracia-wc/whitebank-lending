import type { ChecklistItem } from '@whitebank/core';
import { decodeBase64, resolveChecklist, retainUntil, rowStatus, sanitizeFileName, sniffMediaType } from './index';

const item = (condition: ChecklistItem['condition']): ChecklistItem => ({ documentType: 'valid_id' as never, label: 'x', condition });

describe('document rules', () => {
  it('sniffs media type by signature', () => {
    expect(sniffMediaType(Buffer.from('%PDF-1.4'))).toBe('application/pdf');
    expect(sniffMediaType(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffMediaType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe('image/png');
    expect(sniffMediaType(Buffer.from('MZ'))).toBeNull();
    expect(sniffMediaType(new Uint8Array())).toBeNull();
    expect(sniffMediaType(Buffer.from('x%PDF-'))).toBeNull();
  });

  it('decodes strict base64 only', () => {
    expect(decodeBase64('aGk=')?.toString()).toBe('hi');
    for (const bad of ['', 'aGk', 'aG k=', 'a===', 'aGk=aGk=', 'a-b_']) expect(decodeBase64(bad)).toBeNull();
  });

  it('sanitizes file names', () => {
    expect(sanitizeFileName('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFileName('C:\\x\\my  \tfile\u0000.pdf ')).toBe('my file.pdf');
    expect(sanitizeFileName('a/')).toBe('document');
    expect(sanitizeFileName('   ')).toBe('document');
    expect(sanitizeFileName('a'.repeat(300))).toHaveLength(120);
  });

  it('resolves the checklist with decimal comparison and keeps order', () => {
    const items = [item({ kind: 'always' }), item({ kind: 'amount_above', amount: '150000.00' }), item({ kind: 'employment_years_below', years: 2 })];
    expect(resolveChecklist(items, { requestedAmount: '150000.00', employmentYears: 2 })).toEqual([items[0]]);
    expect(resolveChecklist(items, { requestedAmount: '150000.01', employmentYears: 1 })).toEqual(items);
    expect(resolveChecklist(items, { requestedAmount: '1.00', employmentYears: null })).toEqual([items[0], items[2]]);
  });

  it('derives row status', () => {
    expect(rowStatus(null, null)).toBe('missing');
    expect(rowStatus({ id: 'v' }, null)).toBe('received');
    expect(rowStatus({ id: 'v' }, { decision: 'verified' })).toBe('verified');
    expect(rowStatus({ id: 'v' }, { decision: 'rejected' })).toBe('rejected');
  });

  it('adds retention years in UTC', () => {
    expect(retainUntil(new Date('2026-03-01T10:00:00Z'), 7).toISOString()).toBe('2033-03-01T10:00:00.000Z');
  });
});
