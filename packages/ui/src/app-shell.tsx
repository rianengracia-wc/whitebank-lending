'use client';
import * as React from 'react';
import { Menu } from 'lucide-react';
import { Button } from './components/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from './components/sheet';
import { cn } from './lib/utils';

export const PRODUCT_NAME = 'WhiteBank Lending';
export const MAIN_CONTENT_ID = 'main-content';

export interface NavItem {
  href: string;
  label: string;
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
}: {
  items: NavItem[];
  activePath: string;
  Link: LinkComponent;
  onNavigate?: () => void;
}) {
  // The longest matching entry wins, so "/applications/new" is not also "/applications".
  const best = items
    .filter((i) => isActive(i.href, activePath))
    .sort((a, b) => b.href.length - a.href.length)[0];
  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => {
        const active = item === best;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'block rounded-md px-3 py-2 text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring',
                active && 'bg-muted font-medium',
              )}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export interface AppShellProps {
  items: NavItem[];
  activePath: string;
  linkComponent?: LinkComponent;
  user?: { name: string; roleLabel: string };
  onSignOut?: () => void;
  children?: React.ReactNode;
}

export function AppShell({
  items,
  activePath,
  linkComponent = DefaultLink,
  user,
  onSignOut,
  children,
}: AppShellProps) {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <SkipLink />
      <header className="flex h-14 items-center gap-2 border-b border-border px-4">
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
          </SheetContent>
        </Sheet>
        <span className="min-w-0 truncate text-base font-semibold">{PRODUCT_NAME}</span>
        {user && (
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden text-right text-sm leading-tight sm:block">
              <div className="font-medium">{user.name}</div>
              <div className="text-foreground/70">{user.roleLabel}</div>
            </div>
            <Button variant="outline" onClick={onSignOut}>
              Sign out
            </Button>
          </div>
        )}
      </header>
      <div className="flex min-w-0 flex-1">
        <nav
          aria-label="Main"
          data-testid="inline-nav"
          className="hidden w-60 shrink-0 border-r border-border p-4 lg:block"
        >
          <NavList items={items} activePath={activePath} Link={linkComponent} />
        </nav>
        <main
          id={MAIN_CONTENT_ID}
          tabIndex={-1}
          data-testid="content"
          className="min-w-0 flex-1 p-4 outline-none lg:p-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
