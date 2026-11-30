'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import type { UserDto } from '@whitebank/core/shared';
import { Button } from '@whitebank/ui';
import { homeFor } from '../../lib/server';
import { Alert, inputClass } from '../shared/primitives';

// Synthetic demo users (seed data); shown so reviewers can try each role.
const DEMO_USERS = [
  { username: 'paolo', name: 'Paolo Tan', role: 'Loan officer' },
  { username: 'rina', name: 'Rina Aquino', role: 'Approver' },
  { username: 'carlos', name: 'Carlos Mendoza', role: 'Approver (low authority limit)' },
  { username: 'marco', name: 'Marco Bautista', role: 'Loan operations' },
  { username: 'ella', name: 'Ella Reyes', role: 'Loan operations supervisor' },
  { username: 'diane', name: 'Diane Yu', role: 'Compliance' },
  { username: 'demo', name: 'Demo Operator', role: 'Demo operator' },
  { username: 'celia', name: 'Celia Ortiz', role: 'Credit risk manager' },
  { username: 'leo', name: 'Leo Santiago', role: 'Tenant administrator' },
  { username: 'jun', name: 'Jun Ramos', role: 'Collections' },
];
const DEMO_PASSWORD = 'Demo#2026';

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: form.get('username'), password: form.get('password') }),
      });
      if (res.ok) {
        const { user } = (await res.json()) as { user: UserDto };
        router.replace(homeFor(user.role));
        router.refresh();
        return;
      }
      // One message for 401 and 422 alike: it never says which field was wrong.
      setError(
        res.status === 401 || res.status === 422
          ? 'The sign-in details are not correct. Check them and try again.'
          : 'Sign-in is not available right now. Try again.',
      );
    } catch {
      setError('Sign-in is not available right now. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pt-6 sm:pt-16">
      <span aria-hidden="true" className="grid size-10 place-items-center rounded-lg bg-accent font-display text-lg font-bold text-white">W</span>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Sign in to WhiteBank Lending</h1>
      <p className="mt-1 text-sm text-foreground/70">Staff console for loan origination and booking.</p>
      <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4 rounded-lg border border-border bg-surface p-5" noValidate>
        {error && <Alert>{error}</Alert>}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="username" className="text-sm font-medium">User name</label>
          <input id="username" name="username" autoComplete="username" required className={inputClass} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="password" className="text-sm font-medium">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required className={inputClass} />
        </div>
        <Button type="submit" disabled={busy}>{busy ? 'Signing in' : 'Sign in'}</Button>
      </form>
      <section className="mt-6 rounded-lg bg-muted p-4 text-sm">
        <h2 className="font-medium">Demo users</h2>
        <p className="mt-1 text-foreground/70">Synthetic accounts. Password for all: <code>{DEMO_PASSWORD}</code></p>
        <ul className="mt-2 space-y-1">
          {DEMO_USERS.map((u) => (
            <li key={u.username}>
              <code className="font-medium">{u.username}</code> <span className="text-foreground/70">{u.name}, {u.role}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
