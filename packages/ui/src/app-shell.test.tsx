import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { AppShell } from './app-shell';

// jsdom does not run layout or apply Tailwind breakpoints, so B3 and B4 here check
// the markup only (trigger and inline nav exist, with the responsive classes).
// Real 375 px and 1280 px widths are checked in a browser (task 3.4).

describe('AppShell', () => {
  it('B1: shows the product name, a navigation placeholder and an empty content area', () => {
    render(<AppShell />);
    expect(screen.getByText('WhiteBank Lending')).toBeInTheDocument();
    const nav = screen.getByTestId('inline-nav');
    expect(within(nav).getAllByRole('link')).toHaveLength(1);
    expect(screen.getByTestId('content')).toBeEmptyDOMElement();
  });

  it('B2: offers no application, decision, approval or booking action', () => {
    render(<AppShell />);
    const text = document.body.textContent ?? '';
    expect(text).not.toMatch(/application|decision|approv|booking|book\b/i);
    // the only button is the navigation trigger
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      'Open navigation',
    ]);
  });

  it('B3: a visible navigation trigger exists for the phone layout and opens the sheet', async () => {
    render(<AppShell />);
    const trigger = screen.getByRole('button', { name: 'Open navigation' });
    expect(trigger).toHaveClass('lg:hidden'); // shown by default, hidden only at desktop
    await userEvent.click(trigger);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('B4: an inline navigation exists for the desktop layout', () => {
    render(<AppShell />);
    const nav = screen.getByTestId('inline-nav');
    expect(nav).toHaveClass('hidden', 'lg:block'); // hidden below desktop, inline at lg
    expect(nav.compareDocumentPosition(screen.getByTestId('content'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });
});
