import type { Metadata } from 'next';
import { MAIN_CONTENT_ID, SkipLink } from '@whitebank/ui';
import { StaffShell } from '../components/staff-shell';
import { getCurrentUser } from '../lib/session';
import './globals.css';

export const metadata: Metadata = { title: 'WhiteBank Lending' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  return (
    <html lang="en">
      <body>
        {user ? (
          <StaffShell user={user}>{children}</StaffShell>
        ) : (
          <>
            <SkipLink />
            <main id={MAIN_CONTENT_ID} tabIndex={-1} className="mx-auto min-h-dvh max-w-md p-4 outline-none sm:p-8">
              {children}
            </main>
          </>
        )}
      </body>
    </html>
  );
}
