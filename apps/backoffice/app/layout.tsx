import type { Metadata } from 'next';
import { AppShell } from '@whitebank/ui';
import './globals.css';

export const metadata: Metadata = { title: 'WhiteBank Lending' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
