import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Role } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('../../test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { LoginForm } from './login-form';
import { homeFor } from '../../lib/server';
import { USERS, router } from '../../test-support';

const ROLES: [string, Role, string][] = [
  ['paolo', 'loan_officer', 'Loan officer · Paolo Tan'],
  ['rina', 'approver', 'Approver · Rina Aquino'],
  ['carlos', 'approver', 'Approver, PHP 100,000 limit · Carlos Mendoza'],
  ['marco', 'loan_ops', 'Loan operations · Marco Bautista'],
  ['ella', 'loan_ops_supervisor', 'Loan operations supervisor · Ella Reyes'],
  ['diane', 'compliance', 'Compliance · Diane Yu'],
  ['demo', 'demo_operator', 'Demo operator · Demo Operator'],
  ['celia', 'credit_risk_manager', 'Credit risk manager · Celia Ortiz'],
  ['leo', 'tenant_admin', 'Tenant administrator · Leo Santiago'],
  ['jun', 'collections', 'Collections · Jun Ramos'],
];

const stubFetch = (impl: () => Promise<Response>) => {
  const f = vi.fn(impl);
  vi.stubGlobal('fetch', f);
  return f;
};
const okFor = (role: Role) => () => Promise.resolve(new Response(JSON.stringify({ user: USERS[role] }), { status: 200 }));
const bodyOf = (f: ReturnType<typeof vi.fn>) => JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe('sign-in form: role dropdown', () => {
  it('AC-LGN-01 has one Role select, a Password field and Sign in, and no User name field', () => {
    render(<LoginForm />);
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
    expect(screen.getByLabelText('Role').tagName).toBe('SELECT');
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByLabelText(/user ?name/i)).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('AC-LGN-01 a hidden, read-only username input follows the picked role so a password manager can pair it with the password', async () => {
    const { container } = render(<LoginForm />);
    const hidden = container.querySelector('input[autocomplete="username"]') as HTMLInputElement;
    expect(hidden).not.toBeNull();
    expect(hidden.readOnly).toBe(true);
    expect(hidden.getAttribute('aria-hidden')).toBe('true');
    expect(hidden.tabIndex).toBe(-1);
    expect(hidden.value).toBe('');
    await userEvent.selectOptions(screen.getByLabelText('Role'), 'carlos');
    expect(hidden.value).toBe('carlos');
  });

  it('AC-LGN-01 the first option is "Choose a role" with no username, and it is selected at the start', () => {
    render(<LoginForm />);
    const role = screen.getByLabelText('Role') as HTMLSelectElement;
    const first = within(role).getAllByRole('option')[0] as HTMLOptionElement;
    expect(first).toHaveTextContent('Choose a role');
    expect(first.value).toBe('');
    expect(role.value).toBe('');
  });

  it('AC-LGN-01 no list, table or user names are on the page outside the dropdown', () => {
    const { container } = render(<LoginForm />);
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    const clone = container.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('select').forEach((s) => s.remove());
    for (const [username, , label] of ROLES) {
      const name = label.split(' · ')[1];
      expect(clone.textContent).not.toContain(name);
      expect(clone.textContent).not.toMatch(new RegExp(`\\b${username}\\b`));
    }
  });

  it('AC-LGN-02 the dropdown lists Choose a role and the ten roles in order, as role and person', () => {
    render(<LoginForm />);
    const options = within(screen.getByLabelText('Role')).getAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual(['Choose a role', ...ROLES.map((r) => r[2])]);
  });

  it('AC-LGN-03 each option carries its username as the value', () => {
    render(<LoginForm />);
    const options = within(screen.getByLabelText('Role')).getAllByRole('option') as HTMLOptionElement[];
    expect(options.slice(1).map((o) => o.value)).toEqual(ROLES.map((r) => r[0]));
  });
});

describe('sign-in form: signing in', () => {
  it.each(ROLES)('AC-LGN-03 AC-LGN-07 picking %s (%s) posts that username with the typed password, then lands on homeFor', async (username, role) => {
    const f = stubFetch(okFor(role));
    render(<LoginForm />);
    await userEvent.selectOptions(screen.getByLabelText('Role'), username);
    await userEvent.type(screen.getByLabelText('Password'), 'Demo#2026');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith(homeFor(role)));
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/session');
    expect(init.method).toBe('POST');
    expect(bodyOf(f)).toEqual({ username, password: 'Demo#2026' });
  });

  it('AC-LGN-07 the second approver is its own option and signs in as carlos, not rina', async () => {
    const f = stubFetch(okFor('approver'));
    render(<LoginForm />);
    await userEvent.selectOptions(screen.getByLabelText('Role'), 'carlos');
    await userEvent.type(screen.getByLabelText('Password'), 'pw');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await vi.waitFor(() => expect(f).toHaveBeenCalled());
    expect(bodyOf(f).username).toBe('carlos');
  });

  it('AC-LGN-07 the button shows "Signing in" and is disabled while the request runs', async () => {
    let finish: (r: Response) => void = () => {};
    stubFetch(() => new Promise<Response>((res) => { finish = res; }));
    render(<LoginForm />);
    await userEvent.selectOptions(screen.getByLabelText('Role'), 'paolo');
    await userEvent.type(screen.getByLabelText('Password'), 'pw');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    const busy = await screen.findByRole('button', { name: 'Signing in' });
    expect(busy).toBeDisabled();
    finish(new Response(JSON.stringify({ user: USERS.loan_officer }), { status: 200 }));
    await vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith('/applications'));
  });
});

describe('sign-in form: password', () => {
  it('AC-LGN-05 the Password starts empty and a role pick does not fill it', async () => {
    render(<LoginForm />);
    const pw = screen.getByLabelText('Password') as HTMLInputElement;
    expect(pw.value).toBe('');
    expect(pw).toHaveAttribute('type', 'password');
    await userEvent.selectOptions(screen.getByLabelText('Role'), 'rina');
    expect(pw.value).toBe('');
  });

  it('AC-LGN-05 the screen states the demo password Demo#2026 exactly once', () => {
    render(<LoginForm />);
    expect(screen.getAllByText(/Demo#2026/)).toHaveLength(1);
  });
});

describe('sign-in form: missing role', () => {
  it('AC-LGN-04 Sign in with "Choose a role" sends no request and shows the missing-role alert', async () => {
    const f = stubFetch(okFor('loan_officer'));
    render(<LoginForm />);
    await userEvent.type(screen.getByLabelText('Password'), 'Demo#2026');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose a role to sign in.');
    expect(f).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('AC-LGN-04 the message clears its way once a role is picked and the request is sent', async () => {
    const f = stubFetch(okFor('loan_officer'));
    render(<LoginForm />);
    await userEvent.type(screen.getByLabelText('Password'), 'pw');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await screen.findByRole('alert');
    await userEvent.selectOptions(screen.getByLabelText('Role'), 'paolo');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await vi.waitFor(() => expect(f).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('Choose a role to sign in.')).toBeNull();
  });
});

describe('sign-in form: failures', () => {
  const attempt = async () => {
    render(<LoginForm />);
    await userEvent.selectOptions(screen.getByLabelText('Role'), 'paolo');
    await userEvent.type(screen.getByLabelText('Password'), 'bad');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    return screen.findByRole('alert');
  };

  it.each([401, 422])('AC-LGN-06 a %i shows the unchanged message naming neither field', async (status) => {
    stubFetch(async () => new Response('{}', { status }));
    const alert = await attempt();
    expect(alert).toHaveTextContent('The sign-in details are not correct. Check them and try again.');
    expect(alert.textContent).not.toMatch(/password|user ?name/i);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('AC-LGN-06 a 429 says to wait and names neither field', async () => {
    stubFetch(async () => new Response('{}', { status: 429 }));
    const alert = await attempt();
    expect(alert).toHaveTextContent('Too many sign-in attempts. Wait a minute and try again.');
    expect(alert.textContent).not.toMatch(/password|user ?name/i);
  });

  it('AC-LGN-06 a 500 shows "not available"', async () => {
    stubFetch(async () => new Response('{}', { status: 500 }));
    expect(await attempt()).toHaveTextContent('Sign-in is not available right now. Try again.');
  });

  it('AC-LGN-06 a thrown fetch shows "not available" and does not redirect', async () => {
    stubFetch(() => Promise.reject(new TypeError('network')));
    expect(await attempt()).toHaveTextContent('Sign-in is not available right now. Try again.');
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe('sign-in form: look and access', () => {
  it('AC-LGN-12 has exactly one h1 and says the external services are simulated', () => {
    render(<LoginForm />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByText(/simulated/i)).toBeInTheDocument();
  });

  it('AC-LGN-12 warns that the first sign-in may be slow on the free hosting plan', () => {
    render(<LoginForm />);
    expect(screen.getByText('First sign-in may take a moment.')).toBeInTheDocument();
    expect(screen.getByText(/free hosting plan/i)).toBeInTheDocument();
  });

  it('AC-LGN-12 shows no environment label', () => {
    render(<LoginForm />);
    expect(screen.queryByTestId('env-label')).toBeNull();
    expect(document.body.textContent).not.toContain('Environment:');
  });

  it('AC-LGN-14 Role and Password have labels and the keyboard reaches Role, Password, Sign in in order', async () => {
    render(<LoginForm />);
    expect(screen.getByLabelText('Role')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    await userEvent.tab();
    expect(screen.getByLabelText('Role')).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByLabelText('Password')).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Sign in' })).toHaveFocus();
  });

  // jsdom does not move a native select with the arrow keys; that part is the browser keyboard pass (tasks 4.5).
  it('AC-LGN-14 the first Tab stop is the native Role select, which the keyboard operates', async () => {
    render(<LoginForm />);
    await userEvent.tab();
    const role = screen.getByLabelText('Role') as HTMLSelectElement;
    expect(role).toHaveFocus();
    expect(role.tagName).toBe('SELECT');
  });

  it('AC-LGN-14 the error is announced in a role="alert"', async () => {
    render(<LoginForm />);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect((await screen.findByRole('alert')).getAttribute('role')).toBe('alert');
  });
});
