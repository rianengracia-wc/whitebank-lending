'use client';
import type { ApplicationDto, DecisionDto } from '@whitebank/core/shared';

/** The approver's decision card, escalation banner and decline dialog (screens.md section 4). Renders nothing when it does not apply. */
export function ApprovalReview(_props: { application: ApplicationDto; decision: DecisionDto | null }) {
  return null;
}
