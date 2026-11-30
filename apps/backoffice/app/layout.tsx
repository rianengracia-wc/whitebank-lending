import type { Metadata } from 'next';
import { Bricolage_Grotesque, JetBrains_Mono, Manrope } from 'next/font/google';
import { MAIN_CONTENT_ID, SkipLink } from '@whitebank/ui';
import { ConsoleEnvError } from '../components/shared/console-env-error';
import { EnvLabel } from '../components/shared/env-label';
import { StaffShell } from '../components/shared/staff-shell';
import { Providers } from '../lib/providers';
import { appEnv, consoleEnvProblem } from '../lib/server';
import { getCurrentUser } from '../lib/shared/session';
import { getTenantSettings, themeVars } from '../lib/shared/tenant';
import { TenantProvider } from '../lib/shared/tenant-context';
import './globals.css';

const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope', display: 'swap' });
const bricolage = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-bricolage', weight: ['600', '700', '800'], display: 'swap' });
const jetbrains = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains', display: 'swap' });

export async function generateMetadata(): Promise<Metadata> {
  const { productName } = await getTenantSettings();
  return { title: { default: productName, template: `%s · ${productName}` } };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The settings check comes after the cookies read inside getCurrentUser on purpose: cookies() is a dynamic API, so a
  // build-time prerender never reaches the check and cannot bake the error page into static output.
  const [user, tenant] = await Promise.all([getCurrentUser(), getTenantSettings()]);
  const problem = consoleEnvProblem(process.env);
  return (
    <html lang="en" className={`${manrope.variable} ${bricolage.variable} ${jetbrains.variable}`} style={themeVars(tenant) as React.CSSProperties}>
      <body>
        {problem ? (
          <ConsoleEnvError name={problem} />
        ) : (
          <Providers>
            <TenantProvider settings={tenant}>
              {user ? (
                <StaffShell user={user} badge={<EnvLabel name={appEnv()} />}>
                  {children}
                </StaffShell>
              ) : (
                <>
                  <SkipLink />
                  <main id={MAIN_CONTENT_ID} tabIndex={-1} className="mx-auto min-h-dvh max-w-md p-4 outline-none sm:p-8">
                    <div className="mb-4">
                      <EnvLabel name={appEnv()} />
                    </div>
                    {children}
                  </main>
                </>
              )}
            </TenantProvider>
          </Providers>
        )}
      </body>
    </html>
  );
}
