'use client';
import type { ApplicationDto, DecisionDto } from '@whitebank/core/shared';

/** The referred-case review and the recommendation form for the loan officer (screens.md section 2). Renders nothing when it does not apply. */
export function ReferralReview(_props: { application: ApplicationDto; decision: DecisionDto | null }) {
  return null;
}
