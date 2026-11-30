import type { ApplicationDto, ComplianceRowDto, Role } from '@whitebank/core/shared';

/** What the Compliance screens say and decide, as pure functions: tested without rendering. */

export const READ_ONLY_BANNER = 'This case is under Compliance review and is read-only. No action can be taken.';

/** The banner text of a read-only case, or null for any other case. The wording never mentions why (A24). */
export function readOnlyBanner(app: Pick<ApplicationDto, 'readOnly'>): string | null {
  return app.readOnly ? READ_ONLY_BANNER : null;
}

export interface CaseSections {
  banner: string | null;
  /** The sanctions detail card: Compliance only, on a read-only case. */
  sanctionsDetail: boolean;
  /** A read-only case offers no action to anyone. */
  actions: boolean;
}

export function caseSections(role: Role, app: Pick<ApplicationDto, 'readOnly'>): CaseSections {
  return { banner: readOnlyBanner(app), sanctionsDetail: app.readOnly && role === 'compliance', actions: !app.readOnly };
}

const KYC_WORDS: Record<string, string> = { pass: 'passed', fail: 'failed' };

/** The simulated screening result in words; the raw response stays in its disclosure. An unknown shape is shown as it is. */
export function screeningWords(result: unknown): string {
  if (typeof result === 'string') return result;
  const r = (result ?? {}) as { kyc?: string; sanctionsHit?: boolean; fraud?: string };
  if (typeof r.sanctionsHit !== 'boolean') return JSON.stringify(result);
  return `Sanctions hit: ${r.sanctionsHit ? 'yes' : 'no'}. Identity check: ${KYC_WORDS[r.kyc ?? ''] ?? 'unknown'}. Fraud risk: ${r.fraud ?? 'unknown'}.`;
}

export function complianceQueueHeading(count: number): string {
  return count === 0 ? 'No escalated cases' : `${count} escalated ${count === 1 ? 'case' : 'cases'}`;
}

export interface ComplianceRowView {
  applicationId: string;
  applicantName: string;
  label: string;
}

export function complianceRowView(row: ComplianceRowDto): ComplianceRowView {
  return { applicationId: row.applicationId, applicantName: row.applicantName, label: 'Escalated to Compliance' };
}
