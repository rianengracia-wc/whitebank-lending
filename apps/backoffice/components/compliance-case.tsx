'use client';
import type { ApplicationDto } from '@whitebank/core/shared';

/** Slot on the case page for a read-only case under Compliance review: the banner and, for Compliance, the sanctions detail (screens.md section 4). Built by agent G; the case page already renders it. */
export function ComplianceCase({ application }: { application: ApplicationDto }) {
  void application;
  return null;
}
