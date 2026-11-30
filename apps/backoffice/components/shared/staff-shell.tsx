'use client';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ROLE_LABELS, type UserDto } from '@whitebank/core/shared';
import { AppShell } from '@whitebank/ui';
import { homeFor } from '../../lib/server';
import { navPath } from '../../lib/shared/case-model';
import { navItemsFor } from '../../lib/shared/nav';
import { useTenant } from '../../lib/shared/tenant-context';
import { UserProvider } from '../../lib/shared/user-context';

export function StaffShell({ user, badge, children }: { user: UserDto; badge?: React.ReactNode; children: React.ReactNode }) {
  const pathname = usePathname();
  const from = useSearchParams().get('from');
  const router = useRouter();
  const queries = useQueryClient();
  const tenant = useTenant();

  async function signOut() {
    await fetch('/api/session', { method: 'DELETE' });
    queries.clear(); // the next person to sign in must not see this person's cached cases
    router.replace('/login');
    router.refresh();
  }

  return (
    <UserProvider user={user}>
      <AppShell
        items={navItemsFor(user.role)}
        activePath={navPath(pathname, from, user.role)}
        linkComponent={Link}
        user={{ name: user.fullName, roleLabel: ROLE_LABELS[user.role] }}
        productName={tenant.productName}
        logoUrl={tenant.logoUrl}
        homeHref={homeFor(user.role)}
        badge={badge}
        onSignOut={signOut}
      >
        {children}
      </AppShell>
    </UserProvider>
  );
}
