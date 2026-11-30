'use client';
import * as React from 'react';
import { ClipboardCheck, FilePlus2, FileSearch, FileText, Landmark, Menu, PhoneCall, ShieldCheck, TriangleAlert } from 'lucide-react';
import { Button } from './components/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from './components/sheet';
import { cn } from './lib/utils';

export const PRODUCT_NAME = 'WhiteBank Lending';
export const MAIN_CONTENT_ID = 'main-content';

const NAV_ICONS = { failed: TriangleAlert, compliance: ShieldCheck, applications: FileText, new: FilePlus2, booking: Landmark, referrals: FileSearch, approvals: ClipboardCheck, collections: PhoneCall };

export interface NavItem {
  href: string;
  label: string;
  /** A named icon from the small set this package draws, so the host app imports no icon library. */
  icon?: keyof typeof NAV_ICONS;
}

function Wordmark({ dark, compact, name, logoUrl }: { dark?: boolean; compact?: boolean; name: string; logoUrl?: string | null }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      {logoUrl ? (
        // Fixed box, so the logo loading never shifts the layout.
        <img src={logoUrl} alt={name} width={32} height={32} className="size-8 shrink-0 rounded-lg object-contain" />
      ) : (
        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent font-display text-base font-bold text-white">{name.charAt(0).toUpperCase()}</span>
      )}
      <span className={cn('min-w-0 truncate font-display text-base font-bold tracking-tight', dark && 'text-white', compact && 'max-sm:sr-only')}>{name}</span>
    </span>
  );
}

function Home({ href, Link, children }: { href?: string; Link: LinkComponent; children: React.ReactNode }) {
  return href ? <Link href={href} className="block rounded-md">{children}</Link> : <>{children}</>;
}

/** A link component the host app passes in (for example next/link), so this package imports nothing from Next. */
export type LinkComponent = React.ComponentType<{
  href: string;
  className?: string;
  onClick?: () => void;
  'aria-current'?: 'page';
  children?: React.ReactNode;
}>;

const DefaultLink: LinkComponent = ({ children, ...props }) => <a {...props}>{children}</a>;

export function SkipLink() {
  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-md"
    >
      Skip to main content
    </a>
  );
}

/** An entry is active on its own path and below it ("/applications" is active on "/applications/123"). */
export function isActive(href: string, activePath: string): boolean {
  return activePath === href || activePath.startsWith(`${href}/`);
}

function NavList({
  items,
  activePath,
  Link,
  onNavigate,
  dark,
}: {
  items: NavItem[];
  activePath: string;
  Link: LinkComponent;
  onNavigate?: () => void;
  dark?: boolean;
}) {
  // The longest matching entry wins, so "/applications/new" is not also "/applications".
  const best = items
    .filter((i) => isActive(i.href, activePath))
    .sort((a, b) => b.href.length - a.href.length)[0];
  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => {
        const active = item === best;
        const Icon = item.icon ? NAV_ICONS[item.icon] : null;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex items-center gap-3 rounded-md px-3 py-3 text-sm focus-visible:outline-2 focus-visible:outline-ring',
                dark ? 'text-sidebar-foreground hover:bg-sidebar-hover hover:text-white' : 'hover:bg-muted',
                active && (dark ? 'bg-sidebar-hover font-semibold text-white' : 'bg-muted font-semibold'),
              )}
            >
              {Icon && <Icon className="size-4 shrink-0" aria-hidden="true" />}
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Who is signed in and how to leave: the last thing in the sidebar, and in the phone menu. */
function UserPanel({ user, onSignOut, dark }: { user: { name: string; roleLabel: string }; onSignOut?: () => void; dark?: boolean }) {
  return (
    <div className={cn('mt-auto flex flex-col gap-3 border-t pt-4', dark ? 'border-white/10' : 'border-border')}>
      <div className="min-w-0 px-2 text-sm leading-tight">
        <div className={cn('truncate font-semibold', dark && 'text-white')}>{user.name}</div>
        <div className={dark ? 'text-sidebar-foreground' : 'text-foreground/70'}>{user.roleLabel}</div>
      </div>
      <Button
        variant="outline"
        onClick={onSignOut}
        className={cn('w-full whitespace-nowrap', dark && 'border-white/25 bg-transparent text-sidebar-foreground hover:bg-sidebar-hover hover:text-white')}
      >
        Sign out
      </Button>
    </div>
  );
}

export interface AppShellProps {
  items: NavItem[];
  activePath: string;
  linkComponent?: LinkComponent;
  user?: { name: string; roleLabel: string };
  /** The tenant's product name and logo; the default name and the monogram when omitted. */
  productName?: string;
  logoUrl?: string | null;
  /** Where the logo and product name lead; plain text when omitted. */
  homeHref?: string;
  /** A small marker shown under the name in the sidebar and at the right of the phone header, in the layout flow (the environment name). */
  badge?: React.ReactNode;
  onSignOut?: () => void;
  children?: React.ReactNode;
}

export function AppShell({
  items,
  activePath,
  linkComponent = DefaultLink,
  user,
  productName = PRODUCT_NAME,
  logoUrl,
  homeHref,
  badge,
  onSignOut,
  children,
}: AppShellProps) {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="flex min-h-dvh bg-background text-foreground">
      <SkipLink />
      <aside data-surface="dark" className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-sidebar p-4 lg:flex">
        <div className="mb-8 px-2 pt-1">
          <Home href={homeHref} Link={linkComponent}><Wordmark dark name={productName} logoUrl={logoUrl} /></Home>
          {badge && <div className="mt-3">{badge}</div>}
        </div>
        <nav aria-label="Main" data-testid="inline-nav" className="hidden lg:block">
          <NavList items={items} activePath={activePath} Link={linkComponent} dark />
        </nav>
        {user && <UserPanel user={user} onSignOut={onSignOut} dark />}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center gap-2 border-b border-border bg-surface px-4 lg:hidden">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation">
                <Menu className="size-5" aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent>
              <SheetTitle className="text-sm font-semibold">Navigation</SheetTitle>
              <SheetDescription className="sr-only">Staff navigation</SheetDescription>
              {/* Radix hides the rest of the page while the sheet is open, so only one "Main" landmark is exposed. */}
              <nav aria-label="Main">
                <NavList
                  items={items}
                  activePath={activePath}
                  Link={linkComponent}
                  onNavigate={() => setOpen(false)}
                />
              </nav>
              {user && <UserPanel user={user} onSignOut={onSignOut} />}
            </SheetContent>
          </Sheet>
          <span className="min-w-0 lg:hidden"><Home href={homeHref} Link={linkComponent}><Wordmark compact name={productName} logoUrl={logoUrl} /></Home></span>
          {badge && <span className="ml-auto shrink-0 lg:hidden">{badge}</span>}
        </header>
        <main
          id={MAIN_CONTENT_ID}
          tabIndex={-1}
          data-testid="content"
          className="min-w-0 flex-1 p-4 outline-none lg:p-8"
        >
          {/* Fluid up to a maximum, then centred: a wide monitor never stretches a screen or leaves a dead strip on one side. */}
          <div data-content-column className="mx-auto w-full max-w-[100rem]">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}