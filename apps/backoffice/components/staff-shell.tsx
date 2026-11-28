'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ROLE_LABELS, type UserDto } from '@whitebank/core/shared';
import { AppShell } from '@whitebank/ui';
import { navItemsFor } from '../lib/nav';
import { UserProvider } from '../lib/user-context';

export function StaffShell({ user, children }: { user: UserDto; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  async function signOut() {
    await fetch('/api/session', { method: 'DELETE' });
    router.replace('/login');
    router.refresh();
  }

  return (
    <UserProvider user={user}>
      <AppShell
        items={navItemsFor(user.role)}
        activePath={pathname}
        linkComponent={Link}
        user={{ name: user.fullName, roleLabel: ROLE_LABELS[user.role] }}
        onSignOut={signOut}
      >
        {children}
      </AppShell>
    </UserProvider>
  );
}
