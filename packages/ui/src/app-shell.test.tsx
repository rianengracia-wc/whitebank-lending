import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AppShell, type NavItem } from './app-shell';
import { ConfirmDialog } from './components/confirm-dialog';
import { Button } from './components/button';

// jsdom does not run layout or apply Tailwind breakpoints, so the width checks here look at the
// markup only (trigger and inline nav exist, with the responsive classes). Real 375 px and
// 1280 px widths are checked in a browser (tasks 7.4).

const officer: NavItem[] = [
  { href: '/applications', label: 'Applications' },
  { href: '/applications/new', label: 'New application' },
];
const ops: NavItem[] = [{ href: '/booking', label: 'Booking queue' }];

describe('AppShell navigation', () => {
  it('AC-RL-06 the logo and product name link to the home screen it is given', () => {
    render(<AppShell items={ops} activePath="/booking" homeHref="/booking" productName="Acme Lending" />);
    for (const link of screen.getAllByRole('link', { name: 'Acme Lending' })) expect(link).toHaveAttribute('href', '/booking');
    expect(screen.getAllByRole('link', { name: 'Acme Lending' }).length).toBeGreaterThan(0);
  });

  it('AC-RL-07 shows the logo as plain text when no home is given', () => {
    render(<AppShell items={ops} activePath="/booking" productName="Acme Lending" />);
    expect(screen.queryByRole('link', { name: 'Acme Lending' })).toBeNull();
  });

  it('shows only the items it is given (entries per role)', () => {
    const { unmount } = render(<AppShell items={officer} activePath="/applications" />);
    expect(within(screen.getByTestId('inline-nav')).getAllByRole('link').map((a) => a.textContent)).toEqual([
      'Applications',
      'New application',
    ]);
    unmount();
    render(<AppShell items={ops} activePath="/booking" />);
    expect(within(screen.getByTestId('inline-nav')).getAllByRole('link')).toHaveLength(1);
  });

  it('marks only the active entry with aria-current', () => {
    render(<AppShell items={officer} activePath="/applications/new" />);
    const nav = screen.getByTestId('inline-nav');
    expect(within(nav).getByRole('link', { name: 'New application' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'Applications' })).not.toHaveAttribute('aria-current');
  });

  it('keeps an entry active on a child path', () => {
    render(<AppShell items={officer} activePath="/applications/123" />);
    expect(screen.getByRole('link', { name: 'Applications' })).toHaveAttribute('aria-current', 'page');
  });

  it('uses the link component it is given', () => {
    const Link = vi.fn(({ href, children }: { href: string; children?: React.ReactNode }) => (
      <a href={href} data-custom="yes">
        {children}
      </a>
    ));
    render(<AppShell items={ops} activePath="/booking" linkComponent={Link} />);
    expect(screen.getByRole('link', { name: 'Booking queue' })).toHaveAttribute('data-custom', 'yes');
  });

  it('makes the skip link the first focusable element and targets the main content', async () => {
    render(<AppShell items={officer} activePath="/applications" />);
    await userEvent.tab();
    const skip = screen.getByRole('link', { name: /skip to main content/i });
    expect(skip).toHaveFocus();
    expect(skip).toHaveAttribute('href', '#main-content');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
  });

  it('has a visible navigation trigger for the phone layout and an inline nav for desktop', () => {
    render(<AppShell items={officer} activePath="/applications" />);
    expect(screen.getByRole('button', { name: 'Open navigation' })).toHaveClass('lg:hidden');
    expect(screen.getByTestId('inline-nav')).toHaveClass('hidden', 'lg:block');
  });

  it('closes the phone sheet when an entry is chosen and keeps one Main landmark at a time', async () => {
    render(<AppShell items={officer} activePath="/applications" />);
    expect(screen.getAllByRole('navigation', { name: 'Main' })).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
    const dialog = screen.getByRole('dialog');
    expect(screen.getAllByRole('navigation', { name: 'Main' })).toHaveLength(1);
    await userEvent.click(within(dialog).getByRole('link', { name: 'New application' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the user and calls sign out', async () => {
    const onSignOut = vi.fn();
    render(
      <AppShell
        items={ops}
        activePath="/booking"
        user={{ name: 'Marco Bautista', roleLabel: 'Loan operations' }}
        onSignOut={onSignOut}
      />,
    );
    expect(screen.getByText('Marco Bautista')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(onSignOut).toHaveBeenCalledOnce();
  });

  it('puts the user and Sign out at the bottom of the sidebar, not in the top header', async () => {
    const onSignOut = vi.fn();
    render(<AppShell items={ops} activePath="/booking" user={{ name: 'Marco Bautista', roleLabel: 'Loan operations' }} onSignOut={onSignOut} />);
    const side = screen.getByRole('complementary');
    expect(within(side).getByText('Marco Bautista')).toBeInTheDocument();
    expect(within(side).getByText('Loan operations')).toBeInTheDocument();
    expect(within(side).getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    // The last thing in the sidebar, after the navigation.
    expect(side.lastElementChild).toContainElement(within(side).getByRole('button', { name: 'Sign out' }));
    const header = screen.getByRole('banner');
    expect(within(header).queryByText('Marco Bautista')).not.toBeInTheDocument();
    expect(within(header).queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
    expect(header).toHaveClass('lg:hidden');
  });

  it('shows an optional badge under the name in the sidebar and in the phone header, never as a fixed overlay', () => {
    const { container } = render(<AppShell items={officer} activePath="/applications" badge={<span data-testid="badge">develop</span>} />);
    const badges = screen.getAllByTestId('badge');
    expect(badges).toHaveLength(2);
    expect(container.querySelector('aside')).toContainElement(badges[0]);
    expect(container.querySelector('header')).toContainElement(badges[1]);
    badges.forEach((b) => expect(b.closest('.fixed')).toBeNull());
  });

  it('renders no badge area when none is given', () => {
    render(<AppShell items={officer} activePath="/applications" />);
    expect(screen.queryByTestId('badge')).toBeNull();
  });

  it('marks the sidebar as a dark surface, so the focus ring inside it is the one that is visible on dark', () => {
    render(<AppShell items={ops} activePath="/booking" />);
    expect(screen.getByRole('complementary')).toHaveAttribute('data-surface', 'dark');
    expect(screen.getByRole('banner')).not.toHaveAttribute('data-surface');
  });

  it('keeps the user and Sign out at the bottom of the phone menu', async () => {
    const onSignOut = vi.fn();
    render(<AppShell items={ops} activePath="/booking" user={{ name: 'Marco Bautista', roleLabel: 'Loan operations' }} onSignOut={onSignOut} />);
    await userEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Marco Bautista')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Sign out' }));
    expect(onSignOut).toHaveBeenCalledOnce();
  });

  it('renders no h1 itself, so a page contributes exactly one', () => {
    render(
      <AppShell items={ops} activePath="/booking">
        <h1>Booking queue</h1>
      </AppShell>,
    );
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});

describe('ConfirmDialog', () => {
  function setup() {
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        trigger={<Button>Accept offer</Button>}
        title="Accept this offer?"
        description="Records the offer as accepted."
        confirmLabel="Yes, accept"
        onConfirm={onConfirm}
      />,
    );
    return onConfirm;
  }

  it('AC-F1-29 runs nothing until confirmed', async () => {
    const onConfirm = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Accept offer' }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Yes, accept' }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it('AC-F1-29 cancel closes and runs nothing', async () => {
    const onConfirm = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Accept offer' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
