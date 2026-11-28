import type { Metadata } from 'next';
import { Bricolage_Grotesque, JetBrains_Mono, Manrope } from 'next/font/google';
import { MAIN_CONTENT_ID, SkipLink } from '@whitebank/ui';
import { StaffShell } from '../components/staff-shell';
import { Providers } from '../lib/providers';
import { getCurrentUser } from '../lib/session';
import './globals.css';

const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope', display: 'swap' });
const bricolage = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-bricolage', weight: ['600', '700', '800'], display: 'swap' });
const jetbrains = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains', display: 'swap' });

export const metadata: Metadata = { title: { default: 'WhiteBank Lending', template: '%s · WhiteBank Lending' } };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  return (
    <html lang="en" className={`${manrope.variable} ${bricolage.variable} ${jetbrains.variable}`}>
      <body>
        <Providers>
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
        </Providers>
      </body>
    </html>
  );
}