'use client';
import * as React from 'react';
import { Menu } from 'lucide-react';
import { Button } from './components/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from './components/sheet';

export const PRODUCT_NAME = 'WhiteBank Lending';

// Placeholder only: later slices replace this with real staff destinations.
function NavList() {
  return (
    <ul className="flex flex-col gap-1">
      <li>
        <a
          href="/"
          aria-current="page"
          className="block rounded-md bg-muted px-3 py-2 text-sm font-medium"
        >
          Overview
        </a>
      </li>
    </ul>
  );
}

export function AppShell({ children }: { children?: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="flex h-14 items-center gap-2 border-b border-border px-4">
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation">
              <Menu className="size-5" aria-hidden="true" />
            </Button>
          </SheetTrigger>
          <SheetContent>
            <SheetTitle className="text-sm font-semibold">Navigation</SheetTitle>
            <SheetDescription className="sr-only">Staff navigation</SheetDescription>
            <nav aria-label="Main">
              <NavList />
            </nav>
          </SheetContent>
        </Sheet>
        <span className="text-base font-semibold">{PRODUCT_NAME}</span>
      </header>
      <div className="flex min-w-0 flex-1">
        <nav
          aria-label="Main"
          data-testid="inline-nav"
          className="hidden w-60 shrink-0 border-r border-border p-4 lg:block"
        >
          <NavList />
        </nav>
        <main data-testid="content" className="min-w-0 flex-1 p-4 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
