'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import type { UserDto } from '@whitebank/core/shared';
import { Button, PRODUCT_NAME } from '@whitebank/ui';
import { homeFor } from '../../lib/server';
import { DEMO_PASSWORD, DEMO_USERS, optionLabel } from '../../lib/login/demo-users';
import { MISSING_ROLE_MESSAGE, signInMessage } from '../../lib/login/sign-in-message';
import { Alert, Select, inputClass } from '../shared/primitives';

export function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!username) {
      setError(MISSING_ROLE_MESSAGE);
      return;
    }
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: form.get('password') }),
      });
      if (res.ok) {
        const { user } = (await res.json()) as { user: UserDto };
        router.replace(homeFor(user.role));
        router.refresh();
        return;
      }
      setError(signInMessage(res.status));
    } catch {
      setError(signInMessage(null));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-cols-12 lg:grid-rows-1">
      <aside className="bg-sidebar px-4 py-4 text-sidebar-foreground sm:px-8 sm:py-5 lg:col-span-5 lg:flex lg:flex-col lg:px-12 lg:py-10">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="grid size-10 place-items-center rounded-lg bg-accent font-display text-lg font-bold text-white">W</span>
          <span className="font-display text-lg font-semibold tracking-tight">{PRODUCT_NAME}</span>
        </div>
        <div className="hidden max-w-lg lg:my-auto lg:block">
          <p className="font-display text-3xl font-semibold tracking-tight">Loan decisions you can explain.</p>
          <div className="mt-8 space-y-4 text-base leading-relaxed text-sidebar-foreground/85">
            <p>Every decision shows its inputs, rule set version and reason codes.</p>
            <p>Money is exact, end to end.</p>
            <p>The same person never prepares and approves a booking.</p>
          </div>
        </div>
        <p className="hidden max-w-lg text-xs text-sidebar-foreground/70 lg:block">Bureau, KYC and AML, core banking and e-signature are simulated.</p>
      </aside>
      <div className="flex items-start justify-center bg-background px-4 py-8 sm:px-8 sm:py-12 lg:col-span-7 lg:items-center">
        <div className="w-full max-w-md">
          <h1 className="font-display text-2xl font-semibold tracking-tight">Welcome back</h1>
          <p className="mt-1 text-sm text-foreground/70">Sign in to the {PRODUCT_NAME} staff console.</p>
          <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 sm:p-6" noValidate>
            {error && <Alert>{error}</Alert>}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="role" className="text-sm font-medium">Role</label>
              <Select id="role" name="role" value={username} onChange={(e) => setUsername(e.target.value)}>
                <option value="">Choose a role</option>
                {DEMO_USERS.map((u) => (
                  <option key={u.username} value={u.username}>{optionLabel(u)}</option>
                ))}
              </Select>
              <p className="text-sm text-foreground/70">Demo accounts: pick a role, then enter the password. The password for all is <code>{DEMO_PASSWORD}</code></p>
            </div>
            {/* Not a field: it lets a password manager pair the picked account with the password (a password form wants a username input). */}
            <input type="text" autoComplete="username" value={username} readOnly tabIndex={-1} aria-hidden="true" className="sr-only" />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="password" className="text-sm font-medium">Password</label>
              <input id="password" name="password" type="password" autoComplete="current-password" required className={inputClass} />
            </div>
            <Button type="submit" disabled={busy}>{busy ? 'Signing in' : 'Sign in'}</Button>
          </form>
        </div>
      </div>
    </div>
  );
}
