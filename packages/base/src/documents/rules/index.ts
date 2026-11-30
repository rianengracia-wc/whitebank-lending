import { Money } from '@whitebank/core';
import type { ChecklistItem, DocumentMediaType, DocumentStatus } from '@whitebank/core';

/** The media type from the file's content signature (PDF, JPEG, PNG), or null when it is none of them (AC-S5A-05). */
export function sniffMediaType(bytes: Uint8Array): DocumentMediaType | null {
  const starts = (sig: number[]) => bytes.length >= sig.length && sig.every((b, i) => bytes[i] === b);
  if (starts([0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf';
  if (starts([0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  return null;
}

/** Strict base64: returns the bytes, or null when the text is not valid base64. */
export function decodeBase64(text: string): Buffer | null {
  if (text.length === 0 || text.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(text)) return null;
  return Buffer.from(text, 'base64');
}

/** A trimmed, length-limited display name. It is never used as a path (AC-S5A-19). */
export function sanitizeFileName(name: string): string {
  const last = name.split(/[/\\]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const clean = last.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120).trim();
  return clean || 'document';
}

export interface ChecklistContext {
  /** The requested amount as a decimal string. */
  requestedAmount: string;
  /** From the stored decision inputs; null when the case has no decision record (the row is then included). */
  employmentYears: number | null;
}

/** The items whose condition holds for the case (AC-S5A-01). Money is compared as decimals, never floats. */
export function resolveChecklist(items: ChecklistItem[], context: ChecklistContext): ChecklistItem[] {
  return items.filter(({ condition: c }) => {
    if (c.kind === 'always') return true;
    if (c.kind === 'amount_above') return new Money(context.requestedAmount).gt(c.amount);
    return context.employmentYears === null || context.employmentYears < c.years;
  });
}

/** Missing with no version; Received after a version; otherwise the latest review of that version (AC-S5A-13 to 15). */
export function rowStatus(latestVersion: { id: string } | null, latestReview: { decision: 'verified' | 'rejected' } | null): DocumentStatus {
  if (!latestVersion) return 'missing';
  return latestReview ? latestReview.decision : 'received';
}

/** The upload time plus the retention years (AC-S5A-23). */
export function retainUntil(uploadedAt: Date, years: number): Date {
  const d = new Date(uploadedAt);
  d.setUTCFullYear(d.getUTCFullYear() + years);
  return d;
}
