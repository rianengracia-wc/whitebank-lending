import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('next/navigation', async () => {
  const s = await import('../../test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { ApplicationsList } from './applications-list';
import { application, mockApi, renderAs } from '../../test-support';

const many = (n: number) => Array.from({ length: n }, (_, i) => application({ id: `a${i + 1}`, applicantName: `Person ${String(i + 1).padStart(3, '0')}` }));

describe('applications list paging', () => {
  beforeEach(() => window.history.replaceState(null, '', '/applications'));

  it('AC-S14A-16 shows 25 rows of 60 and a pager; Next requests limit=25&offset=25', async () => {
    const api = mockApi({ 'GET /applications': many(60) });
    renderAs('loan_officer', <ApplicationsList />);
    expect(await screen.findByText('Person 001')).toBeInTheDocument();
    expect(screen.getByText('Person 025')).toBeInTheDocument();
    expect(screen.queryByText('Person 026')).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Applications pages' })).toHaveTextContent('Showing 1 to 25 of 60');
    expect(api.calls.some((c) => c.url.includes('limit=25') && c.url.includes('offset=0'))).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Person 026')).toBeInTheDocument();
    expect(screen.queryByText('Person 001')).not.toBeInTheDocument();
    expect(api.calls.some((c) => c.url.includes('limit=25') && c.url.includes('offset=25'))).toBe(true);
    expect(screen.getByRole('navigation', { name: 'Applications pages' })).toHaveTextContent('Showing 26 to 50 of 60');
  });

  it('AC-S14A-16 no rows keeps the empty state and shows no pager', async () => {
    mockApi({ 'GET /applications': [] });
    renderAs('loan_officer', <ApplicationsList />);
    await screen.findByText('There are no applications yet.');
    expect(screen.queryByRole('navigation', { name: 'Applications pages' })).not.toBeInTheDocument();
  });

  it('AC-S14A-16 the list is aria-busy while the next page loads', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    mockApi({ 'GET /applications': many(60) });
    const real = globalThis.fetch;
    renderAs('loan_officer', <ApplicationsList />);
    await screen.findByText('Person 001');
    vi.stubGlobal('fetch', async (...args: Parameters<typeof fetch>) => {
      if (String(args[0]).includes('offset=25')) await gate;
      return real(...args);
    });
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() => expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'true'));
    release();
    await screen.findByText('Person 026');
    expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'false');
  });
});
