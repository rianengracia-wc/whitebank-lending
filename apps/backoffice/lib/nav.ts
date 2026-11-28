import { can, type Role } from '@whitebank/core/shared';
import type { NavItem } from '@whitebank/ui';

/** Cosmetic only: the API enforces permissions (ADR-003). */
export function navItemsFor(role: Role): NavItem[] {
  const items: NavItem[] = [];
  if (can(role, 'view_all_applications')) items.push({ href: '/applications', label: 'Applications' });
  if (can(role, 'create_application')) items.push({ href: '/applications/new', label: 'New application' });
  if (can(role, 'prepare_booking')) items.push({ href: '/booking', label: 'Booking queue' });
  return items;
}
