import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Role } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('./test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { LoginForm } from './components/login-form';
import { StaffShell } from './components/staff-shell';
import { USERS, fail, mockApi, nav, router, withQueries } from './test-support';

beforeEach(() => {
  vi.clearAllMocks();
  nav.pathname = '/applications';
});

async function signIn(username: string) {
  await userEvent.type(screen.getByLabelText('User name'), username);
  await userEvent.type(screen.getByLabelText('Password'), 'pw');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('sign-in screen', () => {
  it('AC-F1-01 UI: a wrong password shows a readable message that does not name a field', async () => {
    mockApi({ 'POST /api/session': fail(401, { detail: 'Invalid credentials' }) });
    render(<LoginForm />);
    await signIn('paolo');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The sign-in details are not correct');
    expect(alert.textContent).not.toMatch(/password|user ?name/i);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('AC-F1-01 UI: lists the demo credentials and has exactly one h1', () => {
    render(<LoginForm />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByText('ella')).toBeInTheDocument();
  });

  it.each<[Role, string, string]>([
    ['loan_officer', 'paolo', '/applications'],
    ['approver', 'rina', '/approvals'],
    ['loan_ops', 'marco', '/booking'],
    ['loan_ops_supervisor', 'ella', '/booking'],
  ])('AC-F1-01 UI: %s lands on %s home %s', async (role, username, home) => {
    // /api/session is not under /api/bff, so this stub matches the full path key
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ user: USERS[role] }), { status: 200 })));
    render(<LoginForm />);
    await signIn(username);
    await vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith(home));
  });
});

describe('staff shell', () => {
  it('entries by role: a loan officer and a loan ops user see only their own work (loan ops also sees Booking failed, AC-S3-33)', () => {
    const { unmount } = render(withQueries(<StaffShell user={USERS.loan_officer}>x</StaffShell>));
    const names = (nav_: HTMLElement) => within(nav_).getAllByRole('link').map((a) => a.textContent);
    expect(names(screen.getByTestId('inline-nav'))).toEqual(['Applications', 'Referrals', 'New application']);
    unmount();
    render(withQueries(<StaffShell user={USERS.loan_ops}>x</StaffShell>));
    expect(names(screen.getByTestId('inline-nav'))).toEqual(['Booking queue', 'Booking failed']);
  });

  it('approver sees the list but no form; supervisor sees the queue', () => {
    const { unmount } = render(withQueries(<StaffShell user={USERS.approver}>x</StaffShell>));
    expect(within(screen.getByTestId('inline-nav')).getAllByRole('link').map((a) => a.textContent)).toEqual(['Approvals', 'Applications']);
    unmount();
    render(withQueries(<StaffShell user={USERS.loan_ops_supervisor}>x</StaffShell>));
    expect(within(screen.getByTestId('inline-nav')).getAllByRole('link').map((a) => a.textContent)).toEqual(['Booking queue', 'Booking failed', 'Reports']);
  });

  it('marks the entry of the current screen as active', () => {
    nav.pathname = '/applications/new';
    render(withQueries(<StaffShell user={USERS.loan_officer}>x</StaffShell>));
    expect(screen.getByRole('link', { name: 'New application' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Applications' })).not.toHaveAttribute('aria-current');
  });

  it('shows the signed-in user, and sign out clears the session and returns to sign-in', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    render(withQueries(<StaffShell user={USERS.loan_ops}>x</StaffShell>));
    expect(screen.getByText('Marco Bautista')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login'));
    expect(fetchMock).toHaveBeenCalledWith('/api/session', { method: 'DELETE' });
  });
});
