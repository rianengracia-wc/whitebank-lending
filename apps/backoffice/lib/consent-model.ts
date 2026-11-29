import { CONSENT_LABELS, can, type AnyConsentType, type ConsentBlockedAction, type ConsentEventDto, type ConsentRecordDto, type ConsentStatus, type ConsentViewDto, type ConsentsDto, type Role } from '@whitebank/core/shared';

/** What the consent screens say and decide, as pure functions: tested without rendering (LND-CMP-001). */

export const REASON_MESSAGE = 'Give a reason of 3 to 500 characters.';

/** The same rule the API applies (trimmed, 3 to 500); the API still decides. */
export function reasonError(raw: string): string | null {
  const n = raw.trim().length;
  return n < 3 || n > 500 ? REASON_MESSAGE : null;
}

export const STATUS_WORDS: Record<ConsentStatus, string> = { active: 'Active', revoked: 'Revoked', not_given: 'Not given' };

export type ConsentTone = 'success' | 'danger' | 'muted';
export const consentTone = (s: ConsentStatus): ConsentTone => (s === 'active' ? 'success' : s === 'revoked' ? 'danger' : 'muted');

const ACTION_WORDS: Record<ConsentBlockedAction, string> = {
  recommend: 'recommend',
  approve_referral: 'approve a referral',
  accept_offer: 'accept the offer',
  prepare_booking: 'prepare a booking',
  approve_booking: 'approve a booking',
  retry_booking: 'retry a booking',
};

export const consentLabel = (t: AnyConsentType): string => CONSENT_LABELS[t];

export type ConsentControl = 'revoke' | 'grant' | null;

/** Which button a row shows: what the API says is possible, narrowed to what this role may do (cosmetic, ADR-003). */
export function controlFor(c: Pick<ConsentViewDto, 'availableAction'>, role: Role): ConsentControl {
  if (c.availableAction === 'revoke' && can(role, 'revoke_consent')) return 'revoke';
  if (c.availableAction === 'grant' && can(role, 'grant_consent')) return 'grant';
  return null;
}

/** The notice above the list while a credit check or data processing consent is revoked, naming what is blocked as the API reports it. */
export function blockedNotice(data: Pick<ConsentsDto, 'blocks' | 'blockedBy'>): string | null {
  if (data.blocks.length === 0) return null;
  const who = data.blockedBy.map((t) => consentLabel(t).toLowerCase()).join(' and ');
  const what = data.blocks.map((a) => ACTION_WORDS[a]).join(', ');
  return `The ${who} consent is revoked. These actions are blocked until it is granted again: ${what}.`;
}

/** One line of a consent's trail. */
export function trailLine(e: ConsentEventDto, when: (iso: string) => string): string {
  const who = e.actorName ?? 'Unknown user';
  const base = `${e.action === 'granted' ? 'Granted' : 'Revoked'} by ${who}, ${when(e.at)}, terms ${e.termsVersion}, via ${e.channel}`;
  return e.reason ? `${base}. Reason: ${e.reason}` : base;
}

/** The sentence under a consent's name: status, version and the latest change. */
export function consentDetail(c: ConsentViewDto, when: (iso: string) => string): string {
  if (c.status === 'not_given' || !c.changedAt) return 'Not given';
  return `${STATUS_WORDS[c.status]} since ${when(c.changedAt)}, terms ${c.termsVersion}`;
}

export const SIMULATED_TEXT_NOTE = 'Simulated sample text';

// ---- Compliance consent records -------------------------------------------------------------------------

export const RECORD_STATUS_FILTERS: { value: '' | 'active' | 'revoked'; label: string }[] = [
  { value: '', label: 'Any status' },
  { value: 'active', label: 'Active' },
  { value: 'revoked', label: 'Revoked' },
];

export const RECORD_TYPE_FILTERS: { value: '' | AnyConsentType; label: string }[] = [
  { value: '', label: 'Any type' },
  { value: 'credit_check', label: CONSENT_LABELS.credit_check },
  { value: 'data_processing', label: CONSENT_LABELS.data_processing },
  { value: 'terms', label: CONSENT_LABELS.terms },
  { value: 'marketing', label: CONSENT_LABELS.marketing },
  { value: 'data_sharing', label: CONSENT_LABELS.data_sharing },
];

/** The ready query string for the filters, empty when none is set. */
export function recordsQuery(status: string, type: string): string {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (type) params.set('type', type);
  const s = params.toString();
  return s ? `?${s}` : '';
}

export function recordsHeading(shown: number, total: number): string {
  if (total === 0) return 'No consent records';
  const noun = total === 1 ? 'consent record' : 'consent records';
  return shown < total ? `Showing the newest ${shown} of ${total} ${noun}` : `${total} ${noun}`;
}

export interface RecordRowView {
  key: string;
  applicantName: string;
  label: string;
  status: string;
  tone: ConsentTone;
  detail: string;
  reason: string | null;
}

export function recordRowView(r: ConsentRecordDto, when: (iso: string) => string): RecordRowView {
  return {
    key: `${r.applicationId}|${r.type}`,
    applicantName: r.applicantName,
    label: consentLabel(r.type),
    status: STATUS_WORDS[r.status],
    tone: consentTone(r.status),
    detail: `terms ${r.termsVersion}, via ${r.channel}, ${r.status === 'revoked' ? 'revoked' : 'last granted'} ${when(r.changedAt)}${r.changedBy ? ` by ${r.changedBy}` : ''}`,
    reason: r.reason,
  };
}

/** The consent records list is for Compliance only (the API refuses every other role; this keeps the page from offering it). */
export const canSeeConsentRecords = (role: Role): boolean => role === 'compliance';
