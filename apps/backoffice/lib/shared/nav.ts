import { can, type Role } from '@whitebank/core/shared';
import type { NavItem } from '@whitebank/ui';

/** Cosmetic only: the API enforces permissions (ADR-003). */
export function navItemsFor(role: Role): NavItem[] {
  const items: NavItem[] = [];
  if (can(role, 'view_approval_queue')) items.push({ href: '/approvals', label: 'Approvals', icon: 'approvals' });
  if (can(role, 'view_all_applications') || can(role, 'view_recommended_applications')) items.push({ href: '/applications', label: 'Applications', icon: 'applications' });
  if (can(role, 'view_referral_queue')) items.push({ href: '/referrals', label: 'Referrals', icon: 'referrals' });
  if (can(role, 'create_application')) items.push({ href: '/applications/new', label: 'New application', icon: 'new' });
  if (can(role, 'prepare_booking') || can(role, 'approve_booking')) items.push({ href: '/booking', label: 'Booking queue', icon: 'booking' });
  if (can(role, 'view_booking_failed_queue')) items.push({ href: '/booking-failed', label: 'Booking failed', icon: 'failed' });
  if (can(role, 'manage_rulesets')) items.push({ href: '/rulesets', label: 'Rule sets', icon: 'approvals' });
  if (can(role, 'work_collections')) items.push({ href: '/collections', label: 'Collections', icon: 'collections' });
  if (can(role, 'view_compliance_queue')) items.push({ href: '/compliance', label: 'Compliance queue', icon: 'compliance' });
  if (can(role, 'view_reports')) items.push({ href: '/reports', label: 'Reports', icon: 'applications' }); // no chart icon in packages/ui; reuse
  return items;
}
