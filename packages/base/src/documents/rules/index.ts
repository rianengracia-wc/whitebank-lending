import type { ChecklistItem, DocumentMediaType, DocumentStatus } from '@whitebank/core';

/**
 * FROZEN SIGNATURES (S5a wave 1). Pure functions, no I/O. Agent A implements them; the service calls them.
 * Bodies below throw until then.
 */
const TODO = (): never => {
  throw new Error('S5a: not implemented yet');
};

/** The media type from the file's content signature (PDF, JPEG, PNG), or null when it is none of them (AC-S5A-05). */
export function sniffMediaType(_bytes: Uint8Array): DocumentMediaType | null {
  return TODO();
}

/** Strict base64: returns the bytes, or null when the text is not valid base64. */
export function decodeBase64(_text: string): Buffer | null {
  return TODO();
}

/** A trimmed, length-limited display name. It is never used as a path (AC-S5A-19). */
export function sanitizeFileName(_name: string): string {
  return TODO();
}

export interface ChecklistContext {
  /** The requested amount as a decimal string. */
  requestedAmount: string;
  /** From the stored decision inputs; null when the case has no decision record (the row is then included). */
  employmentYears: number | null;
}

/** The items whose condition holds for the case (AC-S5A-01). Money is compared as decimals, never floats. */
export function resolveChecklist(_items: ChecklistItem[], _context: ChecklistContext): ChecklistItem[] {
  return TODO();
}

/** Missing with no version; Received after a version; otherwise the latest review of that version (AC-S5A-13 to 15). */
export function rowStatus(_latestVersion: { id: string } | null, _latestReview: { decision: 'verified' | 'rejected' } | null): DocumentStatus {
  return TODO();
}

/** The upload time plus the retention years (AC-S5A-23). */
export function retainUntil(_uploadedAt: Date, _years: number): Date {
  return TODO();
}
